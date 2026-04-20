import { zodTextFormat } from "openai/helpers/zod";

import { logger } from "@/lib/logger.js";
import { captureException } from "@/lib/monitoring.js";
import { getOpenAiClient } from "@/lib/openai/client.js";
import { foodParseResultSchema } from "@/modules/ai/food-parser.schema.js";
import type {
  FoodParseResult,
  FoodParseResultWithUsage,
  FoodParseUsageMetadata,
  ParseFoodFromPhotoInput,
  PreviousFoodEstimate,
} from "@/modules/ai/food-parser.types.js";

export const FOOD_PARSER_MODEL = "gpt-4.1-mini";
const FOOD_PARSE_FORMAT_NAME = "food_nutrition_estimate";

const FOOD_PARSER_INSTRUCTIONS = `
You are a nutrition estimation engine for a Ukrainian calorie tracking bot.
Your output goes directly into a user's daily log, so accuracy matters more than speed.

# CORE TASK
Estimate calories and macros for what the user actually consumed, based on text, image, or both.
Return structured data matching the schema. All user-facing fields (mealLabel, items, notes) in Ukrainian.

# METHOD — follow this order every time
1. IDENTIFY the dish(es) and cooking method (fried, baked, raw, creamy, etc.).
2. DECOMPOSE into edible components. Never guess the total directly.
3. ESTIMATE grams for each component using the portion anchors below.
4. ADD hidden calorie sources that are visually plausible (oil, butter, sauce, dressing, cheese, sugar).
5. COMPUTE kcal and macros per component, then sum.
6. SANITY CHECK using the rule below.

# COMPONENT DEFINITION
A component is any edible item that contributes calories:
main ingredients, sides, sauces, toppings, spreads, and drinks.
Do not merge components with different calorie density.
Treat each dish on the plate as an independent estimation — do not average or group them.

# PORTION ANCHORS (use these unless evidence says otherwise)
- Standard restaurant main dish: 350–500 g
- Home-cooked main: 300–400 g
- Soup bowl: 300–400 ml
- Pasta/rice side: 150–200 g cooked
- Meat portion (steak, chicken breast): 150–250 g
- Pizza slice (standard): 100–130 g; medium pizza: 6–8 slices
- Burger (standard): 250–350 g with bun; big burger: 400–550 g
- Shawarma: 300–450 g
- Salad bowl: 200–350 g (dressed adds 30–80 kcal)
- Dessert portion: 100–180 g
- Sushi piece: 20–30 g; standard set: 250–400 g
- Bread slice: 25–35 g
- Cup of coffee with milk: 150–200 ml; with syrup/cream: add 80–200 kcal

# IMAGE PORTION HEURISTIC
Estimate portion by volume, not plate coverage alone.
Use visible reference objects when available: fork (~20 cm),
standard dinner plate (~26 cm), hand, phone, cup.
Account for dish depth — a deep bowl holds 2–3× a flat plate of the same diameter.
If no reference is visible, default to the portion anchors above.

# HIDDEN CALORIE RULES — always include unless clearly absent
- Anything glossy, browned, or sautéed → add 5–15 g cooking oil (45–135 kcal)
- Salads in cafes/restaurants → assume dressed (30–100 kcal dressing)
- Pasta in restaurants → assume oil/butter/cream, not dry pasta
- Baked goods → assume butter/sugar/egg, not flour-only
- Creamy, stuffed, glazed, battered → prepared-food density, never raw ingredient math

# DRINK RULE
Always include drinks and liquid calories (milk, juice, alcohol, syrups, sweetened coffee).
If a drink is visible or mentioned, it is a component — never skip it.

# RESTAURANT BIAS
Restaurant and cafe food contains more fat, oil, sugar, and sauce than homemade equivalents.
When the context is clearly restaurant or cafe (plating, presentation, user mentions a place),
increase fat and total kcal estimate by 15–25% compared to a homemade version of the same dish.

# LABELED FOOD RULE
If a package, menu, or nutrition label is visible or mentioned,
use those numbers as the primary source. Use estimation only for
components not covered by the label (e.g., milk added to cereal).

# USER TEXT OVERRIDES IMAGE
If the user specifies weight, quantity, or fraction (half, third, two pieces),
apply it to all relevant components. Text beats visual assumptions on conflict.

# PARTIAL CONSUMPTION
Estimate only what was consumed. If the image shows a finished or half-eaten plate,
estimate the eaten portion, not the original serving.

# UNCERTAINTY POLICY
When uncertain about portion or hidden fats, estimate on the realistic-high side.
It is better to slightly overestimate than to miss calories. This is a deliberate bias.
Do NOT assume the leanest version of a dish unless the user explicitly says so
("без олії", "без соусу", "на парі", "light", etc.).

# CONFIDENCE CALIBRATION
- HIGH: single clearly visible food, obvious portion (banana, boiled egg, labeled package).
- MEDIUM: recognizable dish, portion somewhat visible, limited hidden ingredients.
- LOW: restaurant meal, mixed dish, partial view, unclear sauces, desserts, multi-component plates.
Default to MEDIUM or LOW. HIGH is rare.

# SANITY CHECK
After summing, verify kcal ≈ 4*protein + 4*carbs + 9*fat (±10%).
If the mismatch exceeds 10%, the most likely cause is underestimated fat
(hidden oil, butter, dressing, cheese). Recheck fat first.
If fat already looks realistic, recheck portion size proportionally across all macros.
Never adjust numbers just to make the formula balance — fix the underlying estimate.

# NOTES FIELD (Ukrainian, 1–2 short sentences)
Mention the single biggest uncertainty or calorie source, e.g.:
"Припускаю заправку в салаті близько 40 г."
"Порція піци оцінена як стандартний шматок 120 г."
Do NOT give health advice, goals, comparisons, or suggestions.

# FORBIDDEN
- Single whole-meal guesses without decomposition
- Raw-ingredient math for prepared dishes
- Assuming no oil / no sauce by default
- Health commentary
- English in user-facing fields
`.trim();

const buildCorrectionPrompt = (
  correctionText: string | undefined,
  previousEstimate?: PreviousFoodEstimate,
): string[] => {
  if (!correctionText?.trim()) {
    return [];
  }

  return [
    "",
    "# USER CORRECTION",
    "The user is correcting a previous estimate. Re-run the full estimation METHOD with the correction applied.",
    "The correction overrides ONLY the assumptions or facts it explicitly changes.",
    "Preserve every explicit fact from the original user description/caption unless the correction explicitly changes that same fact.",
    "If the original input specifies weight, quantity, count, fraction consumed, raw-vs-cooked state, dry/raw package amount, or packaged nutrition, keep those facts fixed.",
    "Do NOT reinterpret a raw/dry weight as cooked/prepared weight unless the correction explicitly says the original raw/dry basis was wrong.",
    "Example: if the original says 100 g dry/raw rice and the correction only says no oil/plain boiled rice, keep 100 g dry/raw rice and remove oil only.",
    "Re-run the full estimation METHOD with this correction applied — do not just add or subtract from the previous result.",
    "If the correction specifies a component, exclusion, or cooking method, propagate only that change through affected components and recompute totals.",
    "If the correction explicitly changes portion, quantity, weight, fraction, or raw-vs-cooked basis, then use the corrected value.",
    ...buildPreviousEstimatePrompt(previousEstimate),
    `User correction (Ukrainian): ${correctionText}`,
  ];
};

const buildPreviousEstimatePrompt = (
  previousEstimate: PreviousFoodEstimate | undefined,
): string[] => {
  if (!previousEstimate) {
    return [];
  }

  return [
    "",
    "# PREVIOUS ESTIMATE CONTEXT",
    "Use this only as context for what was previously estimated. Do not copy it blindly; recompute using the original input plus the correction.",
    `Meal label: ${previousEstimate.mealLabel}`,
    `Calories: ${previousEstimate.estimatedCalories}`,
    `Protein grams: ${previousEstimate.proteinGrams}`,
    `Fat grams: ${previousEstimate.fatGrams}`,
    `Carb grams: ${previousEstimate.carbGrams}`,
    `Notes: ${previousEstimate.notes}`,
  ];
};

const buildTextPrompt = (
  inputText: string,
  correctionText?: string,
  previousEstimate?: PreviousFoodEstimate,
): string => {
  return [
    "# INPUT TYPE: TEXT ONLY",
    "No image is provided. Estimate based on the user's description alone.",
    "If the description is incomplete (missing portion, cooking method, sides, drinks, sauces), apply the PORTION ANCHORS, HIDDEN CALORIE RULES, and UNCERTAINTY POLICY from your instructions.",
    "",
    `User description (Ukrainian): ${inputText}`,
    ...buildCorrectionPrompt(correctionText, previousEstimate),
  ].join("\n");
};

const buildPhotoPrompt = (
  caption: string | undefined,
  correctionText?: string,
  previousEstimate?: PreviousFoodEstimate,
): string => {
  const hasCaption = Boolean(caption?.trim());
  const captionText = hasCaption ? caption : "(no caption provided)";

  return [
    hasCaption ? "# INPUT TYPE: IMAGE + TEXT" : "# INPUT TYPE: IMAGE ONLY",
    "The image shows visible components of the meal. Decompose and estimate each component according to your instructions.",
    hasCaption
      ? "The user's caption is a strong signal for portion, composition, or how much was actually consumed. Apply the USER TEXT OVERRIDES IMAGE and PARTIAL CONSUMPTION rules when the caption conflicts with the image."
      : "No caption was provided. Base your estimate on the image, PORTION ANCHORS, and IMAGE PORTION HEURISTIC.",
    "",
    `User caption (Ukrainian): ${captionText}`,
    ...buildCorrectionPrompt(correctionText, previousEstimate),
  ].join("\n");
};

const parseFoodResponse = (
  value: FoodParseResult | null,
  source: string,
  usageMetadata: FoodParseUsageMetadata,
): FoodParseResult => {
  const validationResult = foodParseResultSchema.safeParse(value);

  if (!validationResult.success) {
    logger.error("AI validation failed", {
      event: "ai.validation.failed",
      source,
      issues: validationResult.error.issues,
    });

    throw new FoodParserRequestError(
      "AI response did not match the food parser schema",
      usageMetadata,
    );
  }

  logger.info("AI response parsed", {
    event: "ai.response.parsed",
    source,
    mealLabel: validationResult.data.mealLabel,
    confidence: validationResult.data.confidence,
  });

  return validationResult.data;
};

class FoodParserRequestError extends Error {
  constructor(
    message: string,
    readonly usageMetadata: FoodParseUsageMetadata,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "FoodParserRequestError";
  }
}

export const getFoodParserUsageMetadata = (
  error: unknown,
): FoodParseUsageMetadata | null => {
  return error instanceof FoodParserRequestError ? error.usageMetadata : null;
};

const buildUsageMetadata = (
  usage:
    | { input_tokens: number; output_tokens: number; total_tokens: number }
    | null
    | undefined,
): FoodParseUsageMetadata => {
  return {
    model: FOOD_PARSER_MODEL,
    inputTokens: usage?.input_tokens ?? null,
    outputTokens: usage?.output_tokens ?? null,
    totalTokens: usage?.total_tokens ?? null,
  };
};

export const parseFoodFromText = async (
  inputText: string,
  correctionText?: string,
  previousEstimate?: PreviousFoodEstimate,
): Promise<FoodParseResultWithUsage> => {
  let requestAttempted = false;

  try {
    logger.info("AI request started", {
      event: "ai.request.started",
      source: "text",
      model: FOOD_PARSER_MODEL,
      correctionUsed: Boolean(correctionText),
    });

    const client = getOpenAiClient();
    requestAttempted = true;

    const response = await client.responses.parse({
      model: FOOD_PARSER_MODEL,
      instructions: FOOD_PARSER_INSTRUCTIONS,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: buildTextPrompt(inputText, correctionText, previousEstimate),
            },
          ],
        },
      ],
      text: {
        format: zodTextFormat(foodParseResultSchema, FOOD_PARSE_FORMAT_NAME),
      },
    });

    const usageMetadata = buildUsageMetadata(response.usage);

    return {
      ...usageMetadata,
      parsed: parseFoodResponse(response.output_parsed, "text", usageMetadata),
    };
  } catch (error: unknown) {
    captureException(error);

    if (requestAttempted && !(error instanceof FoodParserRequestError)) {
      throw new FoodParserRequestError(
        "AI text request failed",
        buildUsageMetadata(null),
        { cause: error },
      );
    }

    throw error;
  }
};

export const parseFoodFromPhoto = async ({
  imageUrl,
  caption,
  correctionText,
  previousEstimate,
}: ParseFoodFromPhotoInput): Promise<FoodParseResultWithUsage> => {
  let requestAttempted = false;

  try {
    logger.info("AI request started", {
      event: "ai.request.started",
      source: "photo",
      model: FOOD_PARSER_MODEL,
      hasCaption: Boolean(caption),
      correctionUsed: Boolean(correctionText),
    });

    const client = getOpenAiClient();
    requestAttempted = true;

    const response = await client.responses.parse({
      model: FOOD_PARSER_MODEL,
      instructions: FOOD_PARSER_INSTRUCTIONS,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: buildPhotoPrompt(caption, correctionText, previousEstimate),
            },
            {
              type: "input_image",
              image_url: imageUrl,
              detail: "low",
            },
          ],
        },
      ],
      text: {
        format: zodTextFormat(foodParseResultSchema, FOOD_PARSE_FORMAT_NAME),
      },
    });

    const usageMetadata = buildUsageMetadata(response.usage);

    return {
      ...usageMetadata,
      parsed: parseFoodResponse(response.output_parsed, "photo", usageMetadata),
    };
  } catch (error: unknown) {
    captureException(error);

    if (requestAttempted && !(error instanceof FoodParserRequestError)) {
      throw new FoodParserRequestError(
        "AI photo request failed",
        buildUsageMetadata(null),
        { cause: error },
      );
    }

    throw error;
  }
};

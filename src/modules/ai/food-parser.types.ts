import type { z } from "zod";

import type { foodParseResultSchema } from "@/modules/ai/food-parser.schema.js";

export type FoodParseResult = z.infer<typeof foodParseResultSchema>;

export type FoodParseUsageMetadata = {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

export type FoodParseResultWithUsage = FoodParseUsageMetadata & {
  parsed: FoodParseResult;
};

export type PreviousFoodEstimate = Pick<
  FoodParseResult,
  | "mealLabel"
  | "estimatedCalories"
  | "proteinGrams"
  | "fatGrams"
  | "carbGrams"
  | "notes"
>;

export type ParseFoodFromPhotoInput = {
  imageUrl: string;
  caption?: string;
  correctionText?: string;
  previousEstimate?: PreviousFoodEstimate;
};

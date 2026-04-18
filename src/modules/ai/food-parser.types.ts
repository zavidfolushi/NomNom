import type { z } from "zod";

import type { foodParseResultSchema } from "@/modules/ai/food-parser.schema.js";

export type FoodParseResult = z.infer<typeof foodParseResultSchema>;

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

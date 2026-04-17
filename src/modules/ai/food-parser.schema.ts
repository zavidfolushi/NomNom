import { z } from "zod";

export const foodParseResultSchema = z
  .object({
    estimatedCalories: z.number().nonnegative(),
    proteinGrams: z.number().nonnegative(),
    fatGrams: z.number().nonnegative(),
    carbGrams: z.number().nonnegative(),
    mealLabel: z.string(),
    items: z.array(z.string()),
    confidence: z.number().min(0).max(1),
    notes: z.string(),
  })
  .strict();

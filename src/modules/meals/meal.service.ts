import type { Meal } from "@prisma/client";
import { MealStatus } from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";
import type { FoodParseResult } from "@/modules/ai/food-parser.types.js";

type CreateMealInput = {
  userId: string;
  fileId: string | null;
  text: string | null;
};

type CompleteMealInput = Pick<
  FoodParseResult,
  | "estimatedCalories"
  | "proteinGrams"
  | "fatGrams"
  | "carbGrams"
  | "mealLabel"
  | "confidence"
  | "notes"
>;

const roundNutritionValue = (value: number): number => {
  return Math.round(value);
};

export const createMeal = async ({ userId, fileId, text }: CreateMealInput): Promise<Meal> => {
  return prisma.meal.create({
    data: {
      userId,
      fileId,
      text,
      status: MealStatus.PENDING,
    },
  });
};

export const completeMeal = async (
  mealId: string,
  nutritionData: CompleteMealInput,
): Promise<Meal> => {
  return prisma.meal.update({
    where: {
      id: mealId,
    },
    data: {
      estimatedCalories: roundNutritionValue(nutritionData.estimatedCalories),
      proteinGrams: roundNutritionValue(nutritionData.proteinGrams),
      fatGrams: roundNutritionValue(nutritionData.fatGrams),
      carbGrams: roundNutritionValue(nutritionData.carbGrams),
      mealLabel: nutritionData.mealLabel,
      confidence: nutritionData.confidence,
      notes: nutritionData.notes,
      status: MealStatus.COMPLETED,
    },
  });
};

export const failMeal = async (mealId: string): Promise<Meal> => {
  return prisma.meal.update({
    where: {
      id: mealId,
    },
    data: {
      status: MealStatus.FAILED,
    },
  });
};

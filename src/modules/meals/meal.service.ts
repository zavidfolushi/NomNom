import type { Meal } from "@prisma/client";
import { MealStatus, MealType } from "@prisma/client";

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

const getYesterdayMidday = (): Date => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  date.setHours(12, 0, 0, 0);
  return date;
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
      consumedAt: new Date(),
      consumedDayConfirmed: false,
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

export const getMealById = async (mealId: string): Promise<Meal | null> => {
  return prisma.meal.findUnique({
    where: {
      id: mealId,
    },
  });
};

export const updateMealType = async (
  mealId: string,
  mealType: MealType,
): Promise<Meal> => {
  return prisma.meal.update({
    where: {
      id: mealId,
    },
    data: {
      mealType,
    },
  });
};

export const markMealAsToday = async (mealId: string): Promise<Meal> => {
  return prisma.meal.update({
    where: {
      id: mealId,
    },
    data: {
      consumedAt: new Date(),
      consumedDayConfirmed: true,
    },
  });
};

export const markMealAsYesterday = async (mealId: string): Promise<Meal> => {
  return prisma.meal.update({
    where: {
      id: mealId,
    },
    data: {
      consumedAt: getYesterdayMidday(),
      consumedDayConfirmed: true,
    },
  });
};

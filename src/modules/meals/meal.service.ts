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

const startOfToday = (): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

const addDays = (date: Date, days: number): Date => {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
};

const countMealsBetween = async (
  userId: string,
  startDate: Date,
  endDate: Date,
): Promise<number> => {
  return prisma.meal.count({
    where: {
      userId,
      consumedAt: {
        gte: startDate,
        lt: endDate,
      },
    },
  });
};

export type MealDeleteAvailability = {
  hasMeals: boolean;
  hasTodayMeals: boolean;
  hasYesterdayMeals: boolean;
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

export const getMealDeleteAvailability = async (
  userId: string,
): Promise<MealDeleteAvailability> => {
  const today = startOfToday();
  const [allMealsCount, todayMealsCount, yesterdayMealsCount] = await Promise.all([
    prisma.meal.count({
      where: {
        userId,
      },
    }),
    countMealsBetween(userId, today, addDays(today, 1)),
    countMealsBetween(userId, addDays(today, -1), today),
  ]);

  return {
    hasMeals: allMealsCount > 0,
    hasTodayMeals: todayMealsCount > 0,
    hasYesterdayMeals: yesterdayMealsCount > 0,
  };
};

export const deleteLatestMeal = async (userId: string): Promise<boolean> => {
  const meal = await prisma.meal.findFirst({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,
    },
  });

  if (!meal) {
    return false;
  }

  const result = await prisma.meal.deleteMany({
    where: {
      id: meal.id,
      userId,
    },
  });

  return result.count > 0;
};

export const deleteTodayMeals = async (userId: string): Promise<number> => {
  const today = startOfToday();

  const result = await prisma.meal.deleteMany({
    where: {
      userId,
      consumedAt: {
        gte: today,
        lt: addDays(today, 1),
      },
    },
  });

  return result.count;
};

export const deleteYesterdayMeals = async (userId: string): Promise<number> => {
  const today = startOfToday();

  const result = await prisma.meal.deleteMany({
    where: {
      userId,
      consumedAt: {
        gte: addDays(today, -1),
        lt: today,
      },
    },
  });

  return result.count;
};

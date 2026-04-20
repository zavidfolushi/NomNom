import type { Meal } from "@prisma/client";
import { MealStatus, MealType } from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";
import { captureException } from "@/lib/monitoring.js";
import {
  getTodayRangeUtc,
  getYesterdayMiddayUtc,
  getYesterdayRangeUtc,
} from "@/lib/timezone.js";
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

const captureMealOperation = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error: unknown) {
    captureException(error);
    throw error;
  }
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
  return captureMealOperation(() => {
    return prisma.meal.create({
      data: {
        userId,
        fileId,
        text,
        status: MealStatus.PENDING,
      },
    });
  });
};

export const createCompletedMeal = async (
  { userId, fileId, text }: CreateMealInput,
  nutritionData: CompleteMealInput,
): Promise<Meal> => {
  return captureMealOperation(() => {
    return prisma.meal.create({
      data: {
        userId,
        fileId,
        text,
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
  });
};

export const completeMeal = async (
  mealId: string,
  nutritionData: CompleteMealInput,
): Promise<Meal> => {
  return captureMealOperation(() => {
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
  });
};

export const failMeal = async (mealId: string): Promise<Meal> => {
  return captureMealOperation(() => {
    return prisma.meal.update({
      where: {
        id: mealId,
      },
      data: {
        status: MealStatus.FAILED,
      },
    });
  });
};

export const getMealById = async (mealId: string): Promise<Meal | null> => {
  return captureMealOperation(() => {
    return prisma.meal.findUnique({
      where: {
        id: mealId,
      },
    });
  });
};

export const updateMealType = async (
  mealId: string,
  mealType: MealType,
): Promise<Meal> => {
  return captureMealOperation(() => {
    return prisma.meal.update({
      where: {
        id: mealId,
      },
      data: {
        mealType,
      },
    });
  });
};

export const markMealAsToday = async (mealId: string): Promise<Meal> => {
  return captureMealOperation(() => {
    return prisma.meal.update({
      where: {
        id: mealId,
      },
      data: {
        consumedAt: new Date(),
        consumedDayConfirmed: true,
      },
    });
  });
};

export const markMealAsYesterday = async (
  mealId: string,
  timezone: string,
): Promise<Meal> => {
  return captureMealOperation(() => {
    return prisma.meal.update({
      where: {
        id: mealId,
      },
      data: {
        consumedAt: getYesterdayMiddayUtc(timezone),
        consumedDayConfirmed: true,
      },
    });
  });
};

export const getMealDeleteAvailability = async (
  userId: string,
  timezone: string,
): Promise<MealDeleteAvailability> => {
  return captureMealOperation(async () => {
    const today = getTodayRangeUtc(timezone);
    const yesterday = getYesterdayRangeUtc(timezone);
    const [allMealsCount, todayMealsCount, yesterdayMealsCount] = await Promise.all([
      prisma.meal.count({
        where: {
          userId,
        },
      }),
      countMealsBetween(userId, today.startDate, today.endDate),
      countMealsBetween(userId, yesterday.startDate, yesterday.endDate),
    ]);

    return {
      hasMeals: allMealsCount > 0,
      hasTodayMeals: todayMealsCount > 0,
      hasYesterdayMeals: yesterdayMealsCount > 0,
    };
  });
};

export const deleteLatestMeal = async (userId: string): Promise<boolean> => {
  return captureMealOperation(async () => {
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
  });
};

export const deleteTodayMeals = async (
  userId: string,
  timezone: string,
): Promise<number> => {
  return captureMealOperation(async () => {
    const { startDate, endDate } = getTodayRangeUtc(timezone);

    const result = await prisma.meal.deleteMany({
      where: {
        userId,
        consumedAt: {
          gte: startDate,
          lt: endDate,
        },
      },
    });

    return result.count;
  });
};

export const deleteYesterdayMeals = async (
  userId: string,
  timezone: string,
): Promise<number> => {
  return captureMealOperation(async () => {
    const { startDate, endDate } = getYesterdayRangeUtc(timezone);

    const result = await prisma.meal.deleteMany({
      where: {
        userId,
        consumedAt: {
          gte: startDate,
          lt: endDate,
        },
      },
    });

    return result.count;
  });
};

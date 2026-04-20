import type { Meal, MealType } from "@prisma/client";
import { MealStatus, MealType as PrismaMealType } from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";
import { captureException } from "@/lib/monitoring.js";
import {
  getLast7DaysRangeUtc,
  getTodayRangeUtc,
  getUserLocalNow,
  getYesterdayRangeUtc,
} from "@/lib/timezone.js";

type NutritionTotals = {
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbGrams: number;
};

type CompleteNutritionMeal = Meal & {
  mealLabel: string;
  estimatedCalories: number;
  proteinGrams: number;
  fatGrams: number;
  carbGrams: number;
  consumedAt: Date;
};

const captureReportOperation = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error: unknown) {
    captureException(error);
    throw error;
  }
};

export type ReportMeal = {
  mealLabel: string;
  mealType: MealType | null;
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbGrams: number;
};

export type MealTypeGroup = {
  mealType: MealType | null;
  meals: ReportMeal[];
};

export type DayReport = {
  title: string;
  emptyMessage: string;
  groups: MealTypeGroup[];
  totals: NutritionTotals;
};

export type SevenDayAverageReport =
  | {
      hasEnoughData: false;
    }
  | {
      hasEnoughData: true;
      totals: NutritionTotals;
    };

const isCompleteNutritionMeal = (meal: Meal): meal is CompleteNutritionMeal => {
  return (
    meal.mealLabel !== null &&
    meal.estimatedCalories !== null &&
    meal.proteinGrams !== null &&
    meal.fatGrams !== null &&
    meal.carbGrams !== null &&
    meal.consumedAt !== null
  );
};

const toReportMeal = (meal: Meal): ReportMeal => {
  if (!isCompleteNutritionMeal(meal)) {
    throw new Error("Meal has incomplete nutrition fields");
  }

  return {
    mealLabel: meal.mealLabel,
    mealType: meal.mealType,
    calories: meal.estimatedCalories,
    proteinGrams: meal.proteinGrams,
    fatGrams: meal.fatGrams,
    carbGrams: meal.carbGrams,
  };
};

const emptyTotals = (): NutritionTotals => {
  return {
    calories: 0,
    proteinGrams: 0,
    fatGrams: 0,
    carbGrams: 0,
  };
};

const addMealToTotals = (
  totals: NutritionTotals,
  meal: ReportMeal,
): NutritionTotals => {
  return {
    calories: totals.calories + meal.calories,
    proteinGrams: totals.proteinGrams + meal.proteinGrams,
    fatGrams: totals.fatGrams + meal.fatGrams,
    carbGrams: totals.carbGrams + meal.carbGrams,
  };
};

const MEAL_TYPE_REPORT_ORDER: Array<MealType | null> = [
  PrismaMealType.BREAKFAST,
  PrismaMealType.SNACK,
  PrismaMealType.LUNCH,
  PrismaMealType.DINNER,
  null,
];

const groupMealsByType = (meals: ReportMeal[]): MealTypeGroup[] => {
  const groups = new Map<MealType | null, ReportMeal[]>();

  for (const meal of meals) {
    groups.set(meal.mealType, [...(groups.get(meal.mealType) ?? []), meal]);
  }

  return MEAL_TYPE_REPORT_ORDER.flatMap((mealType) => {
    const groupedMeals = groups.get(mealType);

    if (!groupedMeals) {
      return [];
    }

    return [
      {
        mealType,
        meals: groupedMeals,
      },
    ];
  });
};

const getCompletedNutritionMealsBetween = async (
  userId: string,
  startDate: Date,
  endDate: Date,
): Promise<CompleteNutritionMeal[]> => {
  const meals = await prisma.meal.findMany({
    where: {
      userId,
      status: MealStatus.COMPLETED,
      consumedAt: {
        gte: startDate,
        lt: endDate,
      },
    },
    orderBy: {
      consumedAt: "asc",
    },
  });

  return meals.filter(isCompleteNutritionMeal);
};

const getCompletedMealsBetween = async (
  userId: string,
  startDate: Date,
  endDate: Date,
): Promise<ReportMeal[]> => {
  const meals = await getCompletedNutritionMealsBetween(userId, startDate, endDate);

  return meals.map(toReportMeal);
};

const buildDayReport = async (
  userId: string,
  title: string,
  emptyMessage: string,
  startDate: Date,
  endDate: Date,
): Promise<DayReport> => {
  const meals = await getCompletedMealsBetween(userId, startDate, endDate);
  const totals = meals.reduce(addMealToTotals, emptyTotals());

  return {
    title,
    emptyMessage,
    groups: groupMealsByType(meals),
    totals,
  };
};

export const getTodayReport = async (
  userId: string,
  timezone: string,
): Promise<DayReport> => {
  return captureReportOperation(() => {
    const { startDate, endDate } = getTodayRangeUtc(timezone);

    return buildDayReport(
      userId,
      "📅 Сьогодні",
      "Поки пусто. Що їв?",
      startDate,
      endDate,
    );
  });
};

export const getYesterdayReport = async (
  userId: string,
  timezone: string,
): Promise<DayReport> => {
  return captureReportOperation(() => {
    const { startDate, endDate } = getYesterdayRangeUtc(timezone);

    return buildDayReport(
      userId,
      "🌙 Вчора",
      "Не записав нічого.",
      startDate,
      endDate,
    );
  });
};

const formatLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export const getSevenDayAverageReport = async (
  userId: string,
  timezone: string,
): Promise<SevenDayAverageReport> => {
  return captureReportOperation(async () => {
    const { startDate, endDate } = getLast7DaysRangeUtc(timezone);
    const meals = await getCompletedNutritionMealsBetween(userId, startDate, endDate);
    const uniqueDaysWithRecords = new Set(
      meals.map((meal) => formatLocalDateKey(getUserLocalNow(timezone, meal.consumedAt))),
    );

    if (uniqueDaysWithRecords.size < 5) {
      return {
        hasEnoughData: false,
      };
    }

    const reportMeals = meals.map(toReportMeal);
    const totals = reportMeals.reduce(addMealToTotals, emptyTotals());

    return {
      hasEnoughData: true,
      totals: {
        calories: Math.round(totals.calories / 7),
        proteinGrams: Math.round(totals.proteinGrams / 7),
        fatGrams: Math.round(totals.fatGrams / 7),
        carbGrams: Math.round(totals.carbGrams / 7),
      },
    };
  });
};

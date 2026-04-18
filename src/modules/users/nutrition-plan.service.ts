import {
  ActivityLevel,
  MealStatus,
  NutritionGoal,
  Sex,
  type UserProfile,
} from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";
import { getTodayRangeUtc } from "@/lib/timezone.js";

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  [ActivityLevel.LOW]: 1.2,
  [ActivityLevel.MODERATE]: 1.375,
  [ActivityLevel.MEDIUM]: 1.55,
  [ActivityLevel.HIGH]: 1.725,
};

const GOAL_MODIFIERS: Record<NutritionGoal, number> = {
  [NutritionGoal.MAINTENANCE]: 1,
  [NutritionGoal.WEIGHT_LOSS]: 0.85,
  [NutritionGoal.MUSCLE_GAIN]: 1.1,
};

const PROTEIN_GRAMS_PER_KG: Record<NutritionGoal, number> = {
  [NutritionGoal.MAINTENANCE]: 1.8,
  [NutritionGoal.WEIGHT_LOSS]: 2,
  [NutritionGoal.MUSCLE_GAIN]: 1.8,
};

const FAT_GRAMS_PER_KG = 0.9;
const PROTEIN_CALORIES_PER_GRAM = 4;
const FAT_CALORIES_PER_GRAM = 9;
const CARB_CALORIES_PER_GRAM = 4;

export type CompleteNutritionPlanInput = {
  activityLevel: ActivityLevel;
  goal: NutritionGoal;
};

export type NutritionTargets = {
  targetCalories: number;
  targetProteinGrams: number;
  targetFatGrams: number;
  targetCarbGrams: number;
};

export type NutritionProgressMetric = {
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbGrams: number;
};

export type NutritionProgressSummary = {
  remaining: NutritionProgressMetric;
  exceeded: NutritionProgressMetric;
};

type CompleteProfileForNutrition = UserProfile & {
  age: number;
  sex: Sex;
  weightKg: number;
  heightCm: number;
};

type CompleteNutritionPlanProfile = UserProfile & {
  targetCalories: number;
  targetProteinGrams: number;
  targetFatGrams: number;
  targetCarbGrams: number;
};

const isCompleteProfileForNutrition = (
  profile: UserProfile | null,
): profile is CompleteProfileForNutrition => {
  return (
    profile !== null &&
    profile.age !== null &&
    profile.sex !== null &&
    profile.weightKg !== null &&
    profile.heightCm !== null
  );
};

const hasCompleteNutritionPlan = (
  profile: UserProfile | null,
): profile is CompleteNutritionPlanProfile => {
  return (
    profile !== null &&
    profile.isNutritionPlanCompleted &&
    profile.targetCalories !== null &&
    profile.targetProteinGrams !== null &&
    profile.targetFatGrams !== null &&
    profile.targetCarbGrams !== null
  );
};

const calculateBmr = (profile: CompleteProfileForNutrition): number => {
  const base =
    10 * profile.weightKg +
    6.25 * profile.heightCm -
    5 * profile.age;

  return profile.sex === Sex.MALE ? base + 5 : base - 161;
};

export const calculateNutritionTargets = (
  profile: CompleteProfileForNutrition,
  goal: NutritionGoal,
  activityLevel: ActivityLevel,
): NutritionTargets => {
  const targetCaloriesFromFormula = Math.round(
    calculateBmr(profile) *
      ACTIVITY_MULTIPLIERS[activityLevel] *
      GOAL_MODIFIERS[goal],
  );
  const targetProteinGrams = Math.round(
    profile.weightKg * PROTEIN_GRAMS_PER_KG[goal],
  );
  const targetFatGrams = Math.round(profile.weightKg * FAT_GRAMS_PER_KG);
  const proteinCalories = targetProteinGrams * PROTEIN_CALORIES_PER_GRAM;
  const fatCalories = targetFatGrams * FAT_CALORIES_PER_GRAM;
  const carbCalories = Math.max(
    0,
    targetCaloriesFromFormula - proteinCalories - fatCalories,
  );
  const targetCarbGrams = Math.round(carbCalories / CARB_CALORIES_PER_GRAM);
  const targetCalories =
    proteinCalories +
    fatCalories +
    targetCarbGrams * CARB_CALORIES_PER_GRAM;

  return {
    targetCalories,
    targetProteinGrams,
    targetFatGrams,
    targetCarbGrams,
  };
};

export const completeNutritionPlan = async (
  userId: string,
  input: CompleteNutritionPlanInput,
): Promise<CompleteNutritionPlanProfile | null> => {
  const profile = await prisma.userProfile.findUnique({
    where: {
      userId,
    },
  });

  if (!isCompleteProfileForNutrition(profile)) {
    return null;
  }

  const targets = calculateNutritionTargets(
    profile,
    input.goal,
    input.activityLevel,
  );

  const updatedProfile = await prisma.userProfile.update({
    where: {
      userId,
    },
    data: {
      activityLevel: input.activityLevel,
      goal: input.goal,
      targetCalories: targets.targetCalories,
      targetProteinGrams: targets.targetProteinGrams,
      targetFatGrams: targets.targetFatGrams,
      targetCarbGrams: targets.targetCarbGrams,
      isNutritionPlanCompleted: true,
    },
  });

  return hasCompleteNutritionPlan(updatedProfile) ? updatedProfile : null;
};

export const getTodayNutritionProgressSummary = async (
  userId: string,
  timezone: string,
): Promise<NutritionProgressSummary | null> => {
  const profile = await prisma.userProfile.findUnique({
    where: {
      userId,
    },
  });

  if (!hasCompleteNutritionPlan(profile)) {
    return null;
  }

  const { startDate, endDate } = getTodayRangeUtc(timezone);
  const totals = await prisma.meal.aggregate({
    where: {
      userId,
      status: MealStatus.COMPLETED,
      consumedAt: {
        gte: startDate,
        lt: endDate,
      },
    },
    _sum: {
      estimatedCalories: true,
      proteinGrams: true,
      fatGrams: true,
      carbGrams: true,
    },
  });

  const consumed = {
    calories: totals._sum.estimatedCalories ?? 0,
    proteinGrams: totals._sum.proteinGrams ?? 0,
    fatGrams: totals._sum.fatGrams ?? 0,
    carbGrams: totals._sum.carbGrams ?? 0,
  };
  const targets = {
    calories: profile.targetCalories,
    proteinGrams: profile.targetProteinGrams,
    fatGrams: profile.targetFatGrams,
    carbGrams: profile.targetCarbGrams,
  };

  return {
    remaining: {
      calories: Math.max(0, targets.calories - consumed.calories),
      proteinGrams: Math.max(0, targets.proteinGrams - consumed.proteinGrams),
      fatGrams: Math.max(0, targets.fatGrams - consumed.fatGrams),
      carbGrams: Math.max(0, targets.carbGrams - consumed.carbGrams),
    },
    exceeded: {
      calories: Math.max(0, consumed.calories - targets.calories),
      proteinGrams: Math.max(0, consumed.proteinGrams - targets.proteinGrams),
      fatGrams: Math.max(0, consumed.fatGrams - targets.fatGrams),
      carbGrams: Math.max(0, consumed.carbGrams - targets.carbGrams),
    },
  };
};

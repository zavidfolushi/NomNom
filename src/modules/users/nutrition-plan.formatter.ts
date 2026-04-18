import { ActivityLevel, NutritionGoal, type UserProfile } from "@prisma/client";

import type {
  NutritionProgressMetric,
  NutritionProgressSummary,
} from "@/modules/users/nutrition-plan.service.js";

type ProfileWithNutritionTargets = UserProfile & {
  targetCalories: number;
  targetProteinGrams: number;
  targetFatGrams: number;
  targetCarbGrams: number;
};

export const formatNutritionGoalLabel = (
  goal: NutritionGoal | null | undefined,
): string => {
  switch (goal) {
    case NutritionGoal.MAINTENANCE:
      return "Підтримка";
    case NutritionGoal.WEIGHT_LOSS:
      return "Схуднення";
    case NutritionGoal.MUSCLE_GAIN:
      return "Набір маси";
    case null:
    case undefined:
      return "—";
  }
};

export const formatActivityLevelLabel = (activityLevel: ActivityLevel): string => {
  switch (activityLevel) {
    case ActivityLevel.LOW:
      return "Низька";
    case ActivityLevel.MODERATE:
      return "Помірна";
    case ActivityLevel.MEDIUM:
      return "Середня";
    case ActivityLevel.HIGH:
      return "Висока";
  }
};

export const formatNutritionPlanCompletedMessage = (
  profile: ProfileWithNutritionTargets,
): string => {
  return [
    "Готово ✅",
    "",
    "Твоя орієнтовна денна норма:",
    "",
    `🔥 Калорії: ${profile.targetCalories} ккал`,
    `Б: ${profile.targetProteinGrams} г`,
    `Ж: ${profile.targetFatGrams} г`,
    `В: ${profile.targetCarbGrams} г`,
    "",
    "Це орієнтовний розрахунок, який можна змінити пізніше в профілі.",
  ].join("\n");
};

const formatRemainingLines = (remaining: NutritionProgressMetric): string[] => {
  const lines: string[] = [];

  if (remaining.calories > 0) {
    lines.push(`🔥 ${remaining.calories} ккал`);
  }

  if (remaining.proteinGrams > 0) {
    lines.push(`Б: ${remaining.proteinGrams} г`);
  }

  if (remaining.fatGrams > 0) {
    lines.push(`Ж: ${remaining.fatGrams} г`);
  }

  if (remaining.carbGrams > 0) {
    lines.push(`В: ${remaining.carbGrams} г`);
  }

  return lines;
};

const formatExceededLines = (exceeded: NutritionProgressMetric): string[] => {
  const lines: string[] = [];

  if (exceeded.calories > 0) {
    lines.push(`🔥 +${exceeded.calories} ккал`);
  }

  if (exceeded.proteinGrams > 0) {
    lines.push(`Б: +${exceeded.proteinGrams} г`);
  }

  if (exceeded.fatGrams > 0) {
    lines.push(`Ж: +${exceeded.fatGrams} г`);
  }

  if (exceeded.carbGrams > 0) {
    lines.push(`В: +${exceeded.carbGrams} г`);
  }

  return lines;
};

export const formatNutritionProgressSummary = (
  summary: NutritionProgressSummary,
): string => {
  const remainingLines = formatRemainingLines(summary.remaining);
  const exceededLines = formatExceededLines(summary.exceeded);

  if (remainingLines.length > 0 && exceededLines.length > 0) {
    return [
      "Залишилось на сьогодні:",
      ...remainingLines,
      "",
      "Перевищення:",
      ...exceededLines,
    ].join("\n");
  }

  if (exceededLines.length > 0) {
    return [
      "Сьогодні вже є перевищення:",
      ...exceededLines,
    ].join("\n");
  }

  return [
    "Залишилось на сьогодні:",
    ...remainingLines,
  ].join("\n");
};

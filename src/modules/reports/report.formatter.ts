import { MealType } from "@prisma/client";

import type {
  DayReport,
  MealTypeGroup,
  SevenDayAverageReport,
} from "@/modules/reports/report.service.js";

const formatMealTypeTitle = (mealType: MealType | null): string => {
  switch (mealType) {
    case MealType.BREAKFAST:
      return "🍳 Сніданок";
    case MealType.LUNCH:
      return "🍽 Обід";
    case MealType.DINNER:
      return "🌙 Вечеря";
    case MealType.SNACK:
      return "🍎 Перекус";
    case null:
      return "Без категорії";
  }
};

const formatGroup = (group: MealTypeGroup): string => {
  const mealLines = group.meals.flatMap((meal) => [
    `${meal.mealLabel} — ${meal.calories} ккал`,
    `Б: ${meal.proteinGrams} • Ж: ${meal.fatGrams} • В: ${meal.carbGrams}`,
  ]);

  return [formatMealTypeTitle(group.mealType), ...mealLines].join("\n");
};

export const formatDayReport = (report: DayReport): string => {
  if (!report.groups.length) {
    return [report.title, "", report.emptyMessage].join("\n");
  }

  return [
    report.title,
    "",
    report.groups.map(formatGroup).join("\n\n"),
    "",
    "Разом:",
    `🔥 ${report.totals.calories} ккал`,
    `Б: ${report.totals.proteinGrams} • Ж: ${report.totals.fatGrams} • В: ${report.totals.carbGrams}`,
  ].join("\n");
};

export const formatSevenDayAverageReport = (
  report: SevenDayAverageReport,
): string => {
  if (!report.hasEnoughData) {
    return [
      "Поки що записів недостатньо для середнього за 7 днів 🙏",
      "Повернись сюди, коли назбирається більше днів.",
    ].join("\n");
  }

  return [
    "📊 Середнє за 7 днів",
    "",
    `🔥 ${report.totals.calories} ккал / день`,
    `Б: ${report.totals.proteinGrams} г`,
    `Ж: ${report.totals.fatGrams} г`,
    `В: ${report.totals.carbGrams} г`,
  ].join("\n");
};

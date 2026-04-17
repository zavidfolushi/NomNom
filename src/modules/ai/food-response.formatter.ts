import type { FoodParseResult } from "@/modules/ai/food-parser.types.js";

const formatRoundedNumber = (value: number): string => {
  return Math.round(value).toString();
};

const formatConfidence = (confidence: number): string => {
  if (confidence >= 0.75) {
    return "висока";
  }

  if (confidence >= 0.4) {
    return "середня";
  }

  return "низька";
};

const formatItems = (items: string[]): string => {
  if (!items.length) {
    return "не визначено";
  }

  return items.join(", ");
};

export const formatFoodParseResult = (result: FoodParseResult): string => {
  return [
    "Орієнтовна оцінка їжі:",
    "",
    `Назва: ${result.mealLabel}`,
    `Склад: ${formatItems(result.items)}`,
    `Калорії: ~${formatRoundedNumber(result.estimatedCalories)} ккал`,
    `Білки: ${formatRoundedNumber(result.proteinGrams)} г`,
    `Жири: ${formatRoundedNumber(result.fatGrams)} г`,
    `Вуглеводи: ${formatRoundedNumber(result.carbGrams)} г`,
    `Впевненість оцінки: ${formatConfidence(result.confidence)}`,
    `Нотатка: ${result.notes}`,
  ].join("\n");
};

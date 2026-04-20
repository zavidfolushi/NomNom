import type { FoodParseResult } from "@/modules/ai/food-parser.types.js";

const formatRoundedNumber = (value: number): string => {
  return Math.round(value).toString();
};

const hasNote = (notes: string): boolean => {
  return notes.trim().length > 0;
};

export const formatFoodParseResult = (result: FoodParseResult): string => {
  const lines = [
    `🍕 ${result.mealLabel}`,
    `🔥 ~${formatRoundedNumber(result.estimatedCalories)} ккал`,
    `Б: ${formatRoundedNumber(result.proteinGrams)} г • Ж: ${formatRoundedNumber(result.fatGrams)} г • В: ${formatRoundedNumber(result.carbGrams)} г`,
  ];

  if (hasNote(result.notes)) {
    lines.push("", `Уточнення: ${result.notes.trim()}`);
  }

  return lines.join("\n");
};

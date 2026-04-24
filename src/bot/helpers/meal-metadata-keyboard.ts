import type { Meal } from "@prisma/client";
import { MealType } from "@prisma/client";
import { InlineKeyboard } from "grammy";

export const MEAL_TYPE_CALLBACK_PREFIX = "meal_type";
export const MEAL_DAY_CALLBACK_PREFIX = "meal_day";

export type MealDay = "TODAY" | "YESTERDAY";

type MealMetadataKeyboardState = Pick<
  Meal,
  "id" | "mealType" | "consumedDayConfirmed"
>;

const buildMealTypeCallbackData = (mealId: string, mealType: MealType): string => {
  return `${MEAL_TYPE_CALLBACK_PREFIX}:${mealId}:${mealType}`;
};

const buildMealDayCallbackData = (mealId: string, mealDay: MealDay): string => {
  return `${MEAL_DAY_CALLBACK_PREFIX}:${mealId}:${mealDay}`;
};

const addMealTypeSection = (keyboard: InlineKeyboard, mealId: string): InlineKeyboard => {
  return keyboard
    .text("🍳 Сніданок", buildMealTypeCallbackData(mealId, MealType.BREAKFAST))
    .text("🍽 Обід", buildMealTypeCallbackData(mealId, MealType.LUNCH))
    .row()
    .text("🌙 Вечеря", buildMealTypeCallbackData(mealId, MealType.DINNER))
    .text("🍎 Перекус", buildMealTypeCallbackData(mealId, MealType.SNACK));
};

const addMealDaySection = (keyboard: InlineKeyboard, mealId: string): InlineKeyboard => {
  return keyboard
    .text("✅ Сьогодні", buildMealDayCallbackData(mealId, "TODAY"))
    .text("🌙 Вчора", buildMealDayCallbackData(mealId, "YESTERDAY"));
};

export const buildMealMetadataKeyboard = (
  meal: MealMetadataKeyboardState,
): InlineKeyboard | undefined => {
  const keyboard = new InlineKeyboard();

  if (meal.mealType === null) {
    return addMealTypeSection(keyboard, meal.id);
  }

  if (!meal.consumedDayConfirmed) {
    return addMealDaySection(keyboard, meal.id);
  }

  return undefined;
};

export const getMealMetadataPromptMessage = (
  meal: MealMetadataKeyboardState,
): string => {
  if (meal.mealType === null) {
    return "Обери прийом їжі 👇";
  }

  if (!meal.consumedDayConfirmed) {
    return "Коли це було? 👇";
  }

  return "Збережено.";
};

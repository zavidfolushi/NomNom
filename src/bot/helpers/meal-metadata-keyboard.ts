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

const addMealTypeSection = (
  keyboard: InlineKeyboard,
  mealId: string,
): InlineKeyboard => {
  return keyboard
    .text("🍳 Сніданок", buildMealTypeCallbackData(mealId, MealType.BREAKFAST))
    .text("🍽 Обід", buildMealTypeCallbackData(mealId, MealType.LUNCH))
    .row()
    .text("🌙 Вечеря", buildMealTypeCallbackData(mealId, MealType.DINNER))
    .text("🍎 Перекус", buildMealTypeCallbackData(mealId, MealType.SNACK));
};

const addMealDaySection = (
  keyboard: InlineKeyboard,
  mealId: string,
): InlineKeyboard => {
  return keyboard
    .text("✅ Сьогодні", buildMealDayCallbackData(mealId, "TODAY"))
    .text("🌙 Вчора", buildMealDayCallbackData(mealId, "YESTERDAY"));
};

export const buildMealMetadataKeyboard = (
  meal: MealMetadataKeyboardState,
): InlineKeyboard | undefined => {
  const shouldShowMealTypeSection = meal.mealType === null;
  const shouldShowMealDaySection = !meal.consumedDayConfirmed;

  if (!shouldShowMealTypeSection && !shouldShowMealDaySection) {
    return undefined;
  }

  const keyboard = new InlineKeyboard();

  if (shouldShowMealTypeSection) {
    addMealTypeSection(keyboard, meal.id);
  }

  if (shouldShowMealTypeSection && shouldShowMealDaySection) {
    keyboard.row();
  }

  if (shouldShowMealDaySection) {
    addMealDaySection(keyboard, meal.id);
  }

  return keyboard;
};

import type { Meal } from "@prisma/client";
import { MealType } from "@prisma/client";

import type { BotContext } from "@/bot/create-bot.js";
import { buildMainMenuKeyboard } from "@/bot/helpers/menu-keyboard.js";
import {
  buildMealMetadataKeyboard,
  MEAL_DAY_CALLBACK_PREFIX,
  MEAL_TYPE_CALLBACK_PREFIX,
  type MealDay,
} from "@/bot/helpers/meal-metadata-keyboard.js";
import { clearSessionMode } from "@/bot/helpers/session-state.js";
import {
  MAIN_MENU_MESSAGE,
  MEAL_METADATA_SAVED_MESSAGE,
  MEAL_METADATA_UNAVAILABLE_MESSAGE,
} from "@/bot/messages.js";
import { logger } from "@/lib/logger.js";
import { getUserTimezone } from "@/lib/timezone.js";
import {
  getMealById,
  markMealAsToday,
  markMealAsYesterday,
  updateMealType,
} from "@/modules/meals/meal.service.js";
import { getUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

type MealCallbackAction =
  | {
      kind: "mealType";
      mealId: string;
      mealType: MealType;
    }
  | {
      kind: "mealDay";
      mealId: string;
      day: MealDay;
    };

const parseMealType = (value: string): MealType | null => {
  switch (value) {
    case MealType.BREAKFAST:
      return MealType.BREAKFAST;
    case MealType.LUNCH:
      return MealType.LUNCH;
    case MealType.DINNER:
      return MealType.DINNER;
    case MealType.SNACK:
      return MealType.SNACK;
    default:
      return null;
  }
};

const parseMealDay = (value: string): MealDay | null => {
  switch (value) {
    case "TODAY":
      return "TODAY";
    case "YESTERDAY":
      return "YESTERDAY";
    default:
      return null;
  }
};

const parseMealCallbackAction = (data: string): MealCallbackAction | null => {
  const [prefix, mealId, value] = data.split(":");

  if (!prefix || !mealId || !value) {
    return null;
  }

  if (prefix === MEAL_TYPE_CALLBACK_PREFIX) {
    const mealType = parseMealType(value);

    if (!mealType) {
      return null;
    }

    return {
      kind: "mealType",
      mealId,
      mealType,
    };
  }

  if (prefix === MEAL_DAY_CALLBACK_PREFIX) {
    const day = parseMealDay(value);

    if (!day) {
      return null;
    }

    return {
      kind: "mealDay",
      mealId,
      day,
    };
  }

  return null;
};

const applyMealCallbackAction = async (
  action: MealCallbackAction,
  timezone: string,
): Promise<Meal> => {
  if (action.kind === "mealType") {
    return updateMealType(action.mealId, action.mealType);
  }

  if (action.day === "TODAY") {
    return markMealAsToday(action.mealId);
  }

  return markMealAsYesterday(action.mealId, timezone);
};

const updateMealMetadataKeyboard = async (
  ctx: BotContext,
  meal: Meal,
): Promise<void> => {
  const keyboard = buildMealMetadataKeyboard(meal);

  if (keyboard) {
    await ctx.editMessageReplyMarkup({
      reply_markup: keyboard,
    });
    return;
  }

  await ctx.editMessageReplyMarkup();
};

const formatMealTypeLabel = (mealType: MealType): string => {
  switch (mealType) {
    case MealType.BREAKFAST:
      return "Сніданок";
    case MealType.LUNCH:
      return "Обід";
    case MealType.DINNER:
      return "Вечеря";
    case MealType.SNACK:
      return "Перекус";
  }
};

const formatMealDayLabel = (day: MealDay): string => {
  if (day === "TODAY") {
    return "сьогодні";
  }

  return "вчора";
};

const getCallbackMessageText = (ctx: BotContext): string | null => {
  const message = ctx.callbackQuery?.message;

  if (!message || !("text" in message)) {
    return null;
  }

  return message.text;
};

const editMealFinalConfirmation = async (
  ctx: BotContext,
  meal: Meal,
  day: MealDay,
): Promise<void> => {
  if (!meal.mealType) {
    await updateMealMetadataKeyboard(ctx, meal);
    return;
  }

  const messageText = getCallbackMessageText(ctx);

  if (!messageText) {
    await ctx.editMessageReplyMarkup();
    return;
  }

  await ctx.editMessageText(
    [
      messageText,
      "",
      `✅ ${formatMealTypeLabel(meal.mealType)} додано до щоденника на ${formatMealDayLabel(day)}`,
    ].join("\n"),
  );
};

export const handleMealMetadataCallback = async (
  ctx: BotContext,
): Promise<void> => {
  const data = ctx.callbackQuery?.data;
  const telegramUserId = ctx.callbackQuery?.from.id;

  if (!data || !telegramUserId) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const action = parseMealCallbackAction(data);

  if (!action) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  try {
    const user = await getOrCreateUser(String(telegramUserId));
    const meal = await getMealById(action.mealId);

    if (!meal || meal.userId !== user.id) {
      logger.info("Meal metadata callback rejected", {
        event: "meal.metadata_callback.rejected",
        mealId: action.mealId,
        userId: user.id,
        telegramUserId,
      });

      await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
      return;
    }

    const profile = await getUserProfile(user.id);
    const timezone = getUserTimezone(profile);
    const updatedMeal = await applyMealCallbackAction(action, timezone);

    if (action.kind === "mealDay") {
      await editMealFinalConfirmation(ctx, updatedMeal, action.day);

      if (updatedMeal.mealType) {
        clearSessionMode(String(telegramUserId));
        await ctx.reply(MAIN_MENU_MESSAGE, {
          reply_markup: buildMainMenuKeyboard(),
        });
      }
    } else {
      await updateMealMetadataKeyboard(ctx, updatedMeal);
    }

    logger.info("Meal metadata updated", {
      event: "meal.metadata.updated",
      mealId: action.mealId,
      userId: user.id,
      telegramUserId,
      action,
    });

    await ctx.answerCallbackQuery(MEAL_METADATA_SAVED_MESSAGE);
  } catch (error: unknown) {
    logger.error("Meal metadata callback failed", {
      event: "meal.metadata_callback.failed",
      error,
      action,
      telegramUserId,
    });

    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
  }
};

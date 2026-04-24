import type { Meal } from "@prisma/client";
import { MealType } from "@prisma/client";
import { GrammyError } from "grammy";

import type { BotContext } from "@/bot/create-bot.js";
import {
  buildDraftMealFinalKeyboard,
  DRAFT_MEAL_CALLBACK_PREFIX,
  DRAFT_MEAL_CONFIRM_ACTION,
  DRAFT_MEAL_CORRECT_ACTION,
  DRAFT_MEAL_DELETE_ACTION,
  type DraftMealAction,
} from "@/bot/helpers/draft-meal-keyboard.js";
import { buildMainMenuKeyboard } from "@/bot/helpers/menu-keyboard.js";
import {
  buildMealMetadataKeyboard,
  MEAL_DAY_CALLBACK_PREFIX,
  MEAL_TYPE_CALLBACK_PREFIX,
  type MealDay,
} from "@/bot/helpers/meal-metadata-keyboard.js";
import {
  handleStaleCallback,
  removeCallbackKeyboard,
} from "@/bot/helpers/stale-callback.js";
import {
  clearSessionMode,
  getConversationState,
  getDraftMeal,
  isDraftMealExpired,
  setMealMetadataSession,
  setSessionMode,
} from "@/bot/helpers/session-state.js";
import {
  confirmDraftMeal,
  replyWithMealMetadata,
} from "@/bot/helpers/process-food-input.js";
import {
  ACTION_UNAVAILABLE_MESSAGE,
  CORRECTION_USAGE_LIMIT_REACHED_MESSAGE,
  CORRECTION_PROMPT_MESSAGE,
  DRAFT_MEAL_CANCELLED_MESSAGE,
  DRAFT_MEAL_EXPIRED_MESSAGE,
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
import { usageService } from "@/modules/usage/usage.service.js";
import { formatNutritionProgressSummary } from "@/modules/users/nutrition-plan.formatter.js";
import { getTodayNutritionProgressSummary } from "@/modules/users/nutrition-plan.service.js";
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

type DraftMealCallbackAction = {
  action: DraftMealAction;
  draftId: string;
};

const parseDraftMealAction = (data: string): DraftMealCallbackAction | null => {
  const [prefix, value, draftId] = data.split(":");

  if (prefix !== DRAFT_MEAL_CALLBACK_PREFIX || !draftId) {
    return null;
  }

  switch (value) {
    case DRAFT_MEAL_CORRECT_ACTION:
      return { action: DRAFT_MEAL_CORRECT_ACTION, draftId };
    case DRAFT_MEAL_CONFIRM_ACTION:
      return { action: DRAFT_MEAL_CONFIRM_ACTION, draftId };
    case DRAFT_MEAL_DELETE_ACTION:
      return { action: DRAFT_MEAL_DELETE_ACTION, draftId };
    default:
      return null;
  }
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

const isTelegramMessageNotModifiedError = (error: unknown): boolean => {
  return (
    error instanceof GrammyError &&
    error.error_code === 400 &&
    error.description.includes("message is not modified")
  );
};

const updateMealMetadataKeyboard = async (
  ctx: BotContext,
  meal: Meal,
): Promise<void> => {
  const keyboard = buildMealMetadataKeyboard(meal);

  try {
    if (keyboard) {
      await ctx.editMessageReplyMarkup({
        reply_markup: keyboard,
      });
      return;
    }

    await ctx.editMessageReplyMarkup();
  } catch (error: unknown) {
    if (isTelegramMessageNotModifiedError(error)) {
      return;
    }

    throw error;
  }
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
  nutritionFeedback: string | null,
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
      `${formatMealTypeLabel(meal.mealType)} на ${formatMealDayLabel(day)} ✅`,
      ...(nutritionFeedback ? ["", nutritionFeedback] : []),
    ].join("\n"),
  );
};

const returnToMenuAfterMissingDraft = async (
  ctx: BotContext,
  telegramUserId: number,
): Promise<void> => {
  clearSessionMode(String(telegramUserId));
  await ctx.reply(MAIN_MENU_MESSAGE, {
    reply_markup: buildMainMenuKeyboard(),
  });
};

export const handleDraftMealCallback = async (
  ctx: BotContext,
): Promise<void> => {
  const data = ctx.callbackQuery?.data;
  const telegramUserId = ctx.callbackQuery?.from.id;

  if (!data || !telegramUserId) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const action = parseDraftMealAction(data);

  if (!action) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const telegramUserIdText = String(telegramUserId);
  const state = getConversationState(telegramUserIdText);

  if (state.flow !== "food_input" || state.step !== "review_draft") {
    await handleStaleCallback(ctx, telegramUserIdText);
    return;
  }

  const draftMeal = getDraftMeal(telegramUserIdText);

  if (!draftMeal) {
    await handleStaleCallback(ctx, telegramUserIdText);
    return;
  }

  if (draftMeal.id !== action.draftId) {
    if (draftMeal.data.correctionUsed) {
      await removeCallbackKeyboard(ctx);
      await ctx.answerCallbackQuery(ACTION_UNAVAILABLE_MESSAGE);
      return;
    }

    await handleStaleCallback(ctx, telegramUserIdText);
    return;
  }

  if (isDraftMealExpired(draftMeal)) {
    clearSessionMode(telegramUserIdText);
    await removeCallbackKeyboard(ctx);
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    await ctx.reply(DRAFT_MEAL_EXPIRED_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  if (action.action === DRAFT_MEAL_CORRECT_ACTION) {
    if (draftMeal.data.correctionUsed) {
      await removeCallbackKeyboard(ctx);
      await ctx.answerCallbackQuery(ACTION_UNAVAILABLE_MESSAGE);
      return;
    }

    const user = await getOrCreateUser(telegramUserIdText);
    const profile = await getUserProfile(user.id);

    if (!(await usageService.checkUsageAvailable(user, profile))) {
      await ctx.editMessageReplyMarkup();
      await ctx.reply(CORRECTION_USAGE_LIMIT_REACHED_MESSAGE, {
        reply_markup: buildDraftMealFinalKeyboard(draftMeal.id),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    setSessionMode(telegramUserIdText, "awaiting_correction");
    await ctx.editMessageReplyMarkup();
    await ctx.reply(CORRECTION_PROMPT_MESSAGE);
    await ctx.answerCallbackQuery();
    return;
  }

  if (action.action === DRAFT_MEAL_DELETE_ACTION) {
    clearSessionMode(telegramUserIdText);
    await ctx.editMessageReplyMarkup();
    await ctx.reply(DRAFT_MEAL_CANCELLED_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    await ctx.answerCallbackQuery();
    return;
  }

  try {
    const confirmedDraftMeal = await confirmDraftMeal(
      telegramUserIdText,
      telegramUserId,
    );

    if (!confirmedDraftMeal) {
      await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
      await returnToMenuAfterMissingDraft(ctx, telegramUserId);
      return;
    }

    await ctx.editMessageReplyMarkup();
    await replyWithMealMetadata(
      ctx,
      confirmedDraftMeal.parsed,
      confirmedDraftMeal.meal,
    );
    await ctx.answerCallbackQuery(MEAL_METADATA_SAVED_MESSAGE);
  } catch (error: unknown) {
    logger.error("Draft meal callback failed", {
      event: "draft_meal.callback.failed",
      error,
      telegramUserId,
      action,
    });

    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
  }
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
    const state = getConversationState(String(telegramUserId));

    if (
      state.flow !== "food_input" ||
      state.data.savedMealId !== action.mealId ||
      (action.kind === "mealType" && state.step !== "metadata_type") ||
      (action.kind === "mealDay" && state.step !== "metadata_day")
    ) {
      await handleStaleCallback(ctx, String(telegramUserId));
      return;
    }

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
      const nutritionSummary =
        action.day === "TODAY" && updatedMeal.mealType
          ? await getTodayNutritionProgressSummary(user.id, timezone)
          : null;
      const nutritionFeedback = nutritionSummary
        ? formatNutritionProgressSummary(nutritionSummary)
        : null;

      await editMealFinalConfirmation(
        ctx,
        updatedMeal,
        action.day,
        nutritionFeedback,
      );

      if (updatedMeal.mealType) {
        clearSessionMode(String(telegramUserId));
        await ctx.reply(MAIN_MENU_MESSAGE, {
          reply_markup: buildMainMenuKeyboard(),
        });
      }
    } else {
      await updateMealMetadataKeyboard(ctx, updatedMeal);

      if (updatedMeal.mealType) {
        setMealMetadataSession(String(telegramUserId), updatedMeal.id, "metadata_day");
      }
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

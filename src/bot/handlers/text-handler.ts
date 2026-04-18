import type { User } from "@prisma/client";

import type { BotContext } from "@/bot/create-bot.js";
import {
  handleProfileTextInput,
  promptTimezoneSelection,
} from "@/bot/handlers/profile-onboarding-handler.js";
import { buildMainMenuKeyboard } from "@/bot/helpers/menu-keyboard.js";
import { clearSessionMode, getSessionMode } from "@/bot/helpers/session-state.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  ANALYSIS_LOADING_MESSAGE,
  IDLE_INPUT_MESSAGE,
  INVALID_FOOD_INPUT_MESSAGE,
  TIMEZONE_REQUIRED_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
import { deleteLoadingMessage } from "@/bot/helpers/delete-loading-message.js";
import { isValidFoodText } from "@/bot/helpers/food-input-guard.js";
import { buildMealMetadataKeyboard } from "@/bot/helpers/meal-metadata-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import { logger } from "@/lib/logger.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { parseFoodFromText } from "@/modules/ai/food-parser.service.js";
import { completeMeal, createMeal, failMeal } from "@/modules/meals/meal.service.js";
import { getUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

const markMealAsFailed = async (mealId: string): Promise<void> => {
  try {
    await failMeal(mealId);
  } catch (error: unknown) {
    logger.error("Meal failed status update failed", {
      event: "meal.failed_status_update.failed",
      error,
      mealId,
    });
  }
};

export const handleText = async (ctx: BotContext): Promise<void> => {
  const message = ctx.message;
  const text = message?.text;

  if (!text) {
    return;
  }

  const telegramUserId = message.from?.id;

  if (!telegramUserId) {
    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  const telegramUserIdText = String(telegramUserId);
  const sessionMode = getSessionMode(telegramUserIdText);

  if (sessionMode === "onboarding") {
    await handleProfileTextInput(ctx, telegramUserIdText, text);
    return;
  }

  if (sessionMode !== "awaiting_food") {
    await ctx.reply(IDLE_INPUT_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  const trimmedText = text.trim();

  if (!isValidFoodText(trimmedText)) {
    await ctx.reply(INVALID_FOOD_INPUT_MESSAGE);
    return;
  }

  let user: User;

  try {
    user = await getOrCreateUser(telegramUserIdText);
    const profile = await getUserProfile(user.id);

    if (!profile?.timezone) {
      await ctx.reply(TIMEZONE_REQUIRED_MESSAGE);
      await promptTimezoneSelection(ctx, telegramUserIdText);
      return;
    }
  } catch (error: unknown) {
    logger.error("Timezone guard failed", {
      event: "timezone.guard.failed",
      error,
      telegramUserId,
      source: "text",
    });

    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  await deleteStoredHelperMessage(ctx, telegramUserIdText);
  clearSessionMode(telegramUserIdText);

  const loadingMessage = await ctx.reply(ANALYSIS_LOADING_MESSAGE);
  let mealId: string | null = null;
  let userId: string | null = null;

  try {
    userId = user.id;

    const meal = await createMeal({
      userId: user.id,
      fileId: null,
      text: trimmedText,
    });
    mealId = meal.id;

    logger.info("Meal saved", {
      event: "meal.saved",
      mealId: meal.id,
      userId: user.id,
      telegramUserId,
      source: "text",
    });

    const parsedFood = await parseFoodFromText(trimmedText);
    const completedMeal = await completeMeal(meal.id, parsedFood);
    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);

    const keyboard = buildMealMetadataKeyboard(completedMeal);
    const replyText = formatFoodParseResult(parsedFood);

    if (keyboard) {
      await ctx.reply(replyText, {
        reply_markup: keyboard,
      });
      return;
    }

    await ctx.reply(replyText);
  } catch (error: unknown) {
    if (mealId) {
      await markMealAsFailed(mealId);
    }

    logger.error("AI text parsing failed", {
      event: "ai.text.parsing.failed",
      error,
      mealId,
      userId,
      telegramUserId,
    });

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await ctx.reply(AI_PROCESSING_FALLBACK_MESSAGE);
  }
};

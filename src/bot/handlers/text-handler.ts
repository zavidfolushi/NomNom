import type { BotContext } from "@/bot/create-bot.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  TEXT_ANALYSIS_LOADING_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
import { deleteLoadingMessage } from "@/bot/helpers/delete-loading-message.js";
import { buildMealMetadataKeyboard } from "@/bot/helpers/meal-metadata-keyboard.js";
import { logger } from "@/lib/logger.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { parseFoodFromText } from "@/modules/ai/food-parser.service.js";
import { completeMeal, createMeal, failMeal } from "@/modules/meals/meal.service.js";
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

  const loadingMessage = await ctx.reply(TEXT_ANALYSIS_LOADING_MESSAGE);
  let mealId: string | null = null;
  let userId: string | null = null;

  try {
    const user = await getOrCreateUser(String(telegramUserId));
    userId = user.id;

    const meal = await createMeal({
      userId: user.id,
      fileId: null,
      text,
    });
    mealId = meal.id;

    logger.info("Meal saved", {
      event: "meal.saved",
      mealId: meal.id,
      userId: user.id,
      telegramUserId,
      source: "text",
    });

    const parsedFood = await parseFoodFromText(text);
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

import type { BotContext } from "@/bot/create-bot.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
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

  const user = await getOrCreateUser(String(telegramUserId));
  const meal = await createMeal({
    userId: user.id,
    fileId: null,
    text,
  });

  logger.info("Meal saved", {
    event: "meal.saved",
    mealId: meal.id,
    userId: user.id,
    telegramUserId,
    source: "text",
  });

  try {
    const parsedFood = await parseFoodFromText(text);
    await completeMeal(meal.id, parsedFood);
    await ctx.reply(formatFoodParseResult(parsedFood));
  } catch (error: unknown) {
    await markMealAsFailed(meal.id);

    logger.error("AI text parsing failed", {
      event: "ai.text.parsing.failed",
      error,
      mealId: meal.id,
      userId: user.id,
      telegramUserId,
    });

    await ctx.reply(AI_PROCESSING_FALLBACK_MESSAGE);
  }
};

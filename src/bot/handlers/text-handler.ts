import type { BotContext } from "../create-bot.js";
import { AI_PROCESSING_FALLBACK_MESSAGE, USER_PROCESSING_FALLBACK_MESSAGE } from "../messages.js";
import { formatFoodParseResult } from "../../modules/ai/food-response.formatter.js";
import { parseFoodFromText } from "../../modules/ai/food-parser.service.js";
import { createMeal } from "../../modules/meals/meal.service.js";
import { getOrCreateUser } from "../../modules/users/user.service.js";
import { logger } from "../../lib/logger.js";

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
    await ctx.reply(formatFoodParseResult(parsedFood));
  } catch (error: unknown) {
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

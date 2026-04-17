import type { BotContext } from "../create-bot.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  PHOTO_PROCESSING_FALLBACK_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "../messages.js";
import { getTelegramFileUrl } from "../helpers/get-telegram-file-url.js";
import { formatFoodParseResult } from "../../modules/ai/food-response.formatter.js";
import { parseFoodFromPhoto } from "../../modules/ai/food-parser.service.js";
import { createMeal } from "../../modules/meals/meal.service.js";
import { getOrCreateUser } from "../../modules/users/user.service.js";
import { logger } from "../../lib/logger.js";

const replyWithPhotoFallback = async (ctx: BotContext): Promise<void> => {
  await ctx.reply(PHOTO_PROCESSING_FALLBACK_MESSAGE);
};

export const handlePhoto = async (ctx: BotContext): Promise<void> => {
  const message = ctx.message;

  if (!message) {
    await replyWithPhotoFallback(ctx);
    return;
  }

  const photos = message.photo;

  if (!photos?.length) {
    await replyWithPhotoFallback(ctx);
    return;
  }

  const largestPhoto = photos.at(-1);

  if (!largestPhoto) {
    await replyWithPhotoFallback(ctx);
    return;
  }

  const caption = message.caption ?? "";
  const telegramUserId = message.from?.id;

  if (!telegramUserId) {
    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  logger.info("Telegram photo message received", {
    event: "telegram.photo.received",
    telegramUserId,
    fileId: largestPhoto.file_id,
    caption,
    photoCount: photos.length,
  });

  const user = await getOrCreateUser(String(telegramUserId));
  const meal = await createMeal({
    userId: user.id,
    fileId: largestPhoto.file_id,
    text: caption || null,
  });

  logger.info("Meal saved", {
    event: "meal.saved",
    mealId: meal.id,
    userId: user.id,
    telegramUserId,
    source: "photo",
    fileId: largestPhoto.file_id,
  });

  try {
    const imageUrl = await getTelegramFileUrl(ctx, largestPhoto.file_id);
    const parsedFood = await parseFoodFromPhoto({
      imageUrl,
      caption,
    });

    await ctx.reply(formatFoodParseResult(parsedFood));
  } catch (error: unknown) {
    logger.error("AI photo parsing failed", {
      event: "ai.photo.parsing.failed",
      error,
      mealId: meal.id,
      userId: user.id,
      telegramUserId,
      fileId: largestPhoto.file_id,
    });

    await ctx.reply(AI_PROCESSING_FALLBACK_MESSAGE);
  }
};

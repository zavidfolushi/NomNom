import type { User } from "@prisma/client";

import type { BotContext } from "@/bot/create-bot.js";
import { promptTimezoneSelection } from "@/bot/handlers/profile-onboarding-handler.js";
import { buildMainMenuKeyboard } from "@/bot/helpers/menu-keyboard.js";
import { clearSessionMode, getSessionMode } from "@/bot/helpers/session-state.js";
import {
  ANALYSIS_LOADING_MESSAGE,
  IDLE_INPUT_MESSAGE,
  INVALID_FOOD_INPUT_MESSAGE,
  PHOTO_AI_PROCESSING_FALLBACK_MESSAGE,
  PHOTO_PROCESSING_FALLBACK_MESSAGE,
  TIMEZONE_REQUIRED_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
import { deleteLoadingMessage } from "@/bot/helpers/delete-loading-message.js";
import { isValidPhotoCaption } from "@/bot/helpers/food-input-guard.js";
import { getTelegramFileUrl } from "@/bot/helpers/get-telegram-file-url.js";
import { buildMealMetadataKeyboard } from "@/bot/helpers/meal-metadata-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import { logger } from "@/lib/logger.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { parseFoodFromPhoto } from "@/modules/ai/food-parser.service.js";
import { completeMeal, createMeal, failMeal } from "@/modules/meals/meal.service.js";
import { getUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

const replyWithPhotoFallback = async (ctx: BotContext): Promise<void> => {
  await ctx.reply(PHOTO_PROCESSING_FALLBACK_MESSAGE);
};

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

  const caption = message.caption?.trim() ?? "";
  const telegramUserId = message.from?.id;

  if (!telegramUserId) {
    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  const telegramUserIdText = String(telegramUserId);

  if (getSessionMode(telegramUserIdText) !== "awaiting_food") {
    await ctx.reply(IDLE_INPUT_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  logger.info("Telegram photo message received", {
    event: "telegram.photo.received",
    telegramUserId,
    fileId: largestPhoto.file_id,
    caption,
    photoCount: photos.length,
  });

  if (!isValidPhotoCaption(caption)) {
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
      source: "photo",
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
      fileId: largestPhoto.file_id,
      text: caption || null,
    });
    mealId = meal.id;

    logger.info("Meal saved", {
      event: "meal.saved",
      mealId: meal.id,
      userId: user.id,
      telegramUserId,
      source: "photo",
      fileId: largestPhoto.file_id,
    });

    const imageUrl = await getTelegramFileUrl(ctx, largestPhoto.file_id);
    const parsedFood = await parseFoodFromPhoto({
      imageUrl,
      caption,
    });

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

    logger.error("Photo processing failed", {
      event: "photo.processing.failed",
      error,
      mealId,
      userId,
      telegramUserId,
      fileId: largestPhoto.file_id,
    });

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await ctx.reply(PHOTO_AI_PROCESSING_FALLBACK_MESSAGE);
  }
};

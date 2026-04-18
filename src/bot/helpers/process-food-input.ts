import type { BotContext } from "@/bot/create-bot.js";
import { deleteLoadingMessage } from "@/bot/helpers/delete-loading-message.js";
import { getTelegramFileUrl } from "@/bot/helpers/get-telegram-file-url.js";
import { buildMealMetadataKeyboard } from "@/bot/helpers/meal-metadata-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import {
  clearSessionMode,
  type PendingFoodAction,
} from "@/bot/helpers/session-state.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  ANALYSIS_LOADING_MESSAGE,
  PHOTO_AI_PROCESSING_FALLBACK_MESSAGE,
  TIMEZONE_SET_ANALYZING_MESSAGE,
} from "@/bot/messages.js";
import { logger } from "@/lib/logger.js";
import { parseFoodFromPhoto, parseFoodFromText } from "@/modules/ai/food-parser.service.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { completeMeal, createMeal, failMeal } from "@/modules/meals/meal.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

type ProcessFoodInputOptions = {
  loadingMessageText?: string;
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

export const processFoodTextInput = async (
  ctx: BotContext,
  telegramUserIdText: string,
  telegramUserId: number,
  text: string,
  options: ProcessFoodInputOptions = {},
): Promise<void> => {
  await deleteStoredHelperMessage(ctx, telegramUserIdText);
  clearSessionMode(telegramUserIdText);

  const loadingMessage = await ctx.reply(
    options.loadingMessageText ?? ANALYSIS_LOADING_MESSAGE,
  );
  let mealId: string | null = null;
  let userId: string | null = null;

  try {
    const user = await getOrCreateUser(telegramUserIdText);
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

export const processFoodPhotoInput = async (
  ctx: BotContext,
  telegramUserIdText: string,
  telegramUserId: number,
  fileId: string,
  caption?: string,
  options: ProcessFoodInputOptions = {},
): Promise<void> => {
  await deleteStoredHelperMessage(ctx, telegramUserIdText);
  clearSessionMode(telegramUserIdText);

  const loadingMessage = await ctx.reply(
    options.loadingMessageText ?? ANALYSIS_LOADING_MESSAGE,
  );
  let mealId: string | null = null;
  let userId: string | null = null;

  try {
    const user = await getOrCreateUser(telegramUserIdText);
    userId = user.id;

    const meal = await createMeal({
      userId: user.id,
      fileId,
      text: caption || null,
    });
    mealId = meal.id;

    logger.info("Meal saved", {
      event: "meal.saved",
      mealId: meal.id,
      userId: user.id,
      telegramUserId,
      source: "photo",
      fileId,
    });

    const imageUrl = await getTelegramFileUrl(ctx, fileId);
    const parsedFood = await parseFoodFromPhoto(
      caption
        ? {
            imageUrl,
            caption,
          }
        : {
            imageUrl,
          },
    );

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
      fileId,
    });

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await ctx.reply(PHOTO_AI_PROCESSING_FALLBACK_MESSAGE);
  }
};

export const processPendingFoodAction = async (
  ctx: BotContext,
  telegramUserIdText: string,
  telegramUserId: number,
  action: PendingFoodAction,
): Promise<void> => {
  if (action.payload.kind === "text") {
    await processFoodTextInput(
      ctx,
      telegramUserIdText,
      telegramUserId,
      action.payload.text,
      { loadingMessageText: TIMEZONE_SET_ANALYZING_MESSAGE },
    );
    return;
  }

  await processFoodPhotoInput(
    ctx,
    telegramUserIdText,
    telegramUserId,
    action.payload.fileId,
    action.payload.caption,
    { loadingMessageText: TIMEZONE_SET_ANALYZING_MESSAGE },
  );
};

import type { Meal } from "@prisma/client";

import type { BotContext } from "@/bot/create-bot.js";
import { deleteLoadingMessage } from "@/bot/helpers/delete-loading-message.js";
import {
  buildDraftMealFinalKeyboard,
  buildDraftMealReviewKeyboard,
} from "@/bot/helpers/draft-meal-keyboard.js";
import { getTelegramFileUrl } from "@/bot/helpers/get-telegram-file-url.js";
import { buildMealMetadataKeyboard } from "@/bot/helpers/meal-metadata-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import {
  clearExpiredDraftMeal,
  clearSessionMode,
  getDraftMeal,
  type PendingFoodAction,
  setDraftMeal,
} from "@/bot/helpers/session-state.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  ANALYSIS_LOADING_MESSAGE,
  CORRECTION_APPLIED_MESSAGE,
  PHOTO_AI_PROCESSING_FALLBACK_MESSAGE,
  TIMEZONE_SET_ANALYZING_MESSAGE,
} from "@/bot/messages.js";
import { logger } from "@/lib/logger.js";
import type { FoodParseResult } from "@/modules/ai/food-parser.types.js";
import { parseFoodFromPhoto, parseFoodFromText } from "@/modules/ai/food-parser.service.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { createCompletedMeal } from "@/modules/meals/meal.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

type ProcessFoodInputOptions = {
  loadingMessageText?: string;
};

type ConfirmedDraftMeal = {
  meal: Meal;
  parsed: FoodParseResult;
};

export type FoodCorrectionProcessResult = "completed" | "expired" | "missing";

const replyWithDraftReview = async (
  ctx: BotContext,
  parsedFood: FoodParseResult,
): Promise<void> => {
  await ctx.reply(formatFoodParseResult(parsedFood), {
    reply_markup: buildDraftMealReviewKeyboard(),
  });
};

const replyWithDraftFinalReview = async (
  ctx: BotContext,
  parsedFood: FoodParseResult,
): Promise<void> => {
  await ctx.reply([
    CORRECTION_APPLIED_MESSAGE,
    "",
    formatFoodParseResult(parsedFood),
  ].join("\n"), {
    reply_markup: buildDraftMealFinalKeyboard(),
  });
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

  try {
    const parsedFood = await parseFoodFromText(text);
    setDraftMeal(telegramUserIdText, {
      kind: "text",
      text,
      parsed: parsedFood,
      correctionUsed: false,
    });

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await replyWithDraftReview(ctx, parsedFood);
  } catch (error: unknown) {
    logger.error("AI text parsing failed", {
      event: "ai.text.parsing.failed",
      error,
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

  try {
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
    setDraftMeal(
      telegramUserIdText,
      caption
        ? {
            kind: "photo",
            fileId,
            caption,
            parsed: parsedFood,
            correctionUsed: false,
          }
        : {
            kind: "photo",
            fileId,
            parsed: parsedFood,
            correctionUsed: false,
          },
    );

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await replyWithDraftReview(ctx, parsedFood);
  } catch (error: unknown) {
    logger.error("Photo processing failed", {
      event: "photo.processing.failed",
      error,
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

export const processFoodCorrectionInput = async (
  ctx: BotContext,
  telegramUserIdText: string,
  telegramUserId: number,
  correctionText: string,
): Promise<FoodCorrectionProcessResult> => {
  if (clearExpiredDraftMeal(telegramUserIdText)) {
    return "expired";
  }

  const draftMeal = getDraftMeal(telegramUserIdText);

  if (!draftMeal || draftMeal.data.correctionUsed) {
    clearSessionMode(telegramUserIdText);
    return "missing";
  }

  const loadingMessage = await ctx.reply(ANALYSIS_LOADING_MESSAGE);

  try {
    const parsedFood =
      draftMeal.data.kind === "text"
        ? await parseFoodFromText(
            draftMeal.data.text,
            correctionText,
            draftMeal.data.parsed,
          )
        : await parseFoodFromPhoto({
            imageUrl: await getTelegramFileUrl(ctx, draftMeal.data.fileId),
            ...(draftMeal.data.caption ? { caption: draftMeal.data.caption } : {}),
            correctionText,
            previousEstimate: draftMeal.data.parsed,
          });

    setDraftMeal(
      telegramUserIdText,
      draftMeal.data.kind === "text"
        ? {
            kind: "text",
            text: draftMeal.data.text,
            parsed: parsedFood,
            correctionText,
            correctionUsed: true,
          }
        : draftMeal.data.caption
          ? {
              kind: "photo",
              fileId: draftMeal.data.fileId,
              caption: draftMeal.data.caption,
              parsed: parsedFood,
              correctionText,
              correctionUsed: true,
            }
          : {
              kind: "photo",
              fileId: draftMeal.data.fileId,
              parsed: parsedFood,
              correctionText,
              correctionUsed: true,
            },
    );

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await replyWithDraftFinalReview(ctx, parsedFood);
    return "completed";
  } catch (error: unknown) {
    logger.error("AI correction parsing failed", {
      event: "ai.correction.parsing.failed",
      error,
      telegramUserId,
      source: draftMeal.data.kind,
    });

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await ctx.reply(AI_PROCESSING_FALLBACK_MESSAGE);
    return "completed";
  }
};

export const confirmDraftMeal = async (
  telegramUserIdText: string,
  telegramUserId: number,
): Promise<ConfirmedDraftMeal | null> => {
  if (clearExpiredDraftMeal(telegramUserIdText)) {
    return null;
  }

  const draftMeal = getDraftMeal(telegramUserIdText);

  if (!draftMeal) {
    return null;
  }

  const user = await getOrCreateUser(telegramUserIdText);
  const completedMeal = await createCompletedMeal(
    {
      userId: user.id,
      fileId: draftMeal.data.kind === "photo" ? draftMeal.data.fileId : null,
      text:
        draftMeal.data.kind === "text"
          ? draftMeal.data.text
          : draftMeal.data.caption ?? null,
    },
    draftMeal.data.parsed,
  );

  clearSessionMode(telegramUserIdText);

  logger.info("Meal saved", {
    event: "meal.saved",
    mealId: completedMeal.id,
    userId: user.id,
    telegramUserId,
    source: draftMeal.data.kind,
    correctionUsed: draftMeal.data.correctionUsed,
  });

  return {
    meal: completedMeal,
    parsed: draftMeal.data.parsed,
  };
};

export const replyWithMealMetadata = async (
  ctx: BotContext,
  parsedFood: FoodParseResult,
  meal: Meal,
): Promise<void> => {
  const keyboard = buildMealMetadataKeyboard(meal);
  const replyText = formatFoodParseResult(parsedFood);

  if (keyboard) {
    await ctx.reply(replyText, {
      reply_markup: keyboard,
    });
    return;
  }

  await ctx.reply(replyText);
};

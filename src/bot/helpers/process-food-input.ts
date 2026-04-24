import type { Meal } from "@prisma/client";

import type { BotContext } from "@/bot/create-bot.js";
import { deleteLoadingMessage } from "@/bot/helpers/delete-loading-message.js";
import {
  buildDraftMealFinalKeyboard,
  buildDraftMealReviewKeyboard,
} from "@/bot/helpers/draft-meal-keyboard.js";
import { getTelegramFileUrl } from "@/bot/helpers/get-telegram-file-url.js";
import {
  buildMealMetadataKeyboard,
  getMealMetadataPromptMessage,
} from "@/bot/helpers/meal-metadata-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import {
  clearExpiredDraftMeal,
  clearSessionMode,
  getDraftMeal,
  setMealMetadataSession,
  type PendingFoodAction,
  setDraftMeal,
} from "@/bot/helpers/session-state.js";
import { isFoodInputTooLong } from "@/bot/helpers/food-input-guard.js";
import {
  AI_PROCESSING_FALLBACK_MESSAGE,
  ANALYSIS_LOADING_MESSAGE,
  CORRECTION_APPLIED_MESSAGE,
  CORRECTION_USAGE_LIMIT_REACHED_MESSAGE,
  DAILY_USAGE_LIMIT_REACHED_MESSAGE,
  FOOD_INPUT_TOO_LONG_MESSAGE,
  PHOTO_AI_PROCESSING_FALLBACK_MESSAGE,
  TIMEZONE_SET_ANALYZING_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
import { logger } from "@/lib/logger.js";
import type {
  FoodParseResult,
  FoodParseUsageMetadata,
} from "@/modules/ai/food-parser.types.js";
import {
  getFoodParserUsageMetadata,
  parseFoodFromPhoto,
  parseFoodFromText,
} from "@/modules/ai/food-parser.service.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { createCompletedMeal } from "@/modules/meals/meal.service.js";
import { calculateEstimatedAiCostUsd } from "@/modules/usage/ai-cost.js";
import {
  type AiUsageEventType,
  recordAiUsageEvent,
} from "@/modules/usage/ai-usage.service.js";
import { usageService } from "@/modules/usage/usage.service.js";
import { getOrCreateUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

type ProcessFoodInputOptions = {
  loadingMessageText?: string;
};

type ConfirmedDraftMeal = {
  meal: Meal;
  parsed: FoodParseResult;
};

type RecordFoodAiUsageInput = FoodParseUsageMetadata & {
  userId: string;
  type: AiUsageEventType;
  wasSuccessful: boolean;
};

export type FoodCorrectionProcessResult = "completed" | "expired" | "missing";

const ensureUsageAllowed = async (
  ctx: BotContext,
  telegramUserIdText: string,
  telegramUserId: number,
  source: "text" | "photo" | "correction",
  replyWithLimitMessage?: () => Promise<void>,
): Promise<boolean> => {
  try {
    const user = await getOrCreateUser(telegramUserIdText);
    const profile = await getOrCreateUserProfile(user.id);
    const result = await usageService.checkAndIncrementUsage(user, profile);

    if (!result.allowed) {
      if (replyWithLimitMessage) {
        await replyWithLimitMessage();
      } else {
        await ctx.reply(DAILY_USAGE_LIMIT_REACHED_MESSAGE);
      }

      return false;
    }

    return true;
  } catch (error: unknown) {
    logger.error("Usage guard failed", {
      event: "usage.guard.failed",
      error,
      telegramUserId,
      source,
    });

    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return false;
  }
};

const replyWithDraftReview = async (
  ctx: BotContext,
  parsedFood: FoodParseResult,
  draftId: string,
): Promise<void> => {
  await ctx.reply(formatFoodParseResult(parsedFood), {
    reply_markup: buildDraftMealReviewKeyboard(draftId),
  });
};

const replyWithDraftFinalReview = async (
  ctx: BotContext,
  parsedFood: FoodParseResult,
  draftId: string,
): Promise<void> => {
  await ctx.reply([
    CORRECTION_APPLIED_MESSAGE,
    "",
    formatFoodParseResult(parsedFood),
  ].join("\n"), {
    reply_markup: buildDraftMealFinalKeyboard(draftId),
  });
};

const recordFoodAiUsage = async ({
  userId,
  type,
  model,
  inputTokens,
  outputTokens,
  totalTokens,
  wasSuccessful,
}: RecordFoodAiUsageInput): Promise<void> => {
  await recordAiUsageEvent({
    userId,
    type,
    model,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCostUsd: calculateEstimatedAiCostUsd({
      model,
      inputTokens,
      outputTokens,
    }),
    wasSuccessful,
  });
};

export const processFoodTextInput = async (
  ctx: BotContext,
  telegramUserIdText: string,
  telegramUserId: number,
  text: string,
  options: ProcessFoodInputOptions = {},
): Promise<void> => {
  const trimmedText = text.trim();

  if (isFoodInputTooLong(trimmedText)) {
    await ctx.reply(FOOD_INPUT_TOO_LONG_MESSAGE);
    return;
  }

  if (!(await ensureUsageAllowed(ctx, telegramUserIdText, telegramUserId, "text"))) {
    return;
  }

  await deleteStoredHelperMessage(ctx, telegramUserIdText);
  clearSessionMode(telegramUserIdText);

  const user = await getOrCreateUser(telegramUserIdText);
  const loadingMessage = await ctx.reply(
    options.loadingMessageText ?? ANALYSIS_LOADING_MESSAGE,
  );

  try {
    const parseResult = await parseFoodFromText(trimmedText);
    const parsedFood = parseResult.parsed;

    await recordFoodAiUsage({
      userId: user.id,
      type: "TEXT_PARSE",
      model: parseResult.model,
      inputTokens: parseResult.inputTokens,
      outputTokens: parseResult.outputTokens,
      totalTokens: parseResult.totalTokens,
      wasSuccessful: true,
    });

    const draftMeal = setDraftMeal(telegramUserIdText, {
      kind: "text",
      text: trimmedText,
      parsed: parsedFood,
      correctionUsed: false,
    });

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await replyWithDraftReview(ctx, parsedFood, draftMeal.id);
  } catch (error: unknown) {
    logger.error("AI text parsing failed", {
      event: "ai.text.parsing.failed",
      error,
      telegramUserId,
    });

    const usageMetadata = getFoodParserUsageMetadata(error);

    if (usageMetadata) {
      await recordFoodAiUsage({
        userId: user.id,
        type: "TEXT_PARSE",
        ...usageMetadata,
        wasSuccessful: false,
      });
    }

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
  const trimmedCaption = caption?.trim();

  if (trimmedCaption && isFoodInputTooLong(trimmedCaption)) {
    await ctx.reply(FOOD_INPUT_TOO_LONG_MESSAGE);
    return;
  }

  if (!(await ensureUsageAllowed(ctx, telegramUserIdText, telegramUserId, "photo"))) {
    return;
  }

  await deleteStoredHelperMessage(ctx, telegramUserIdText);
  clearSessionMode(telegramUserIdText);

  const user = await getOrCreateUser(telegramUserIdText);
  const loadingMessage = await ctx.reply(
    options.loadingMessageText ?? ANALYSIS_LOADING_MESSAGE,
  );

  try {
    const imageUrl = await getTelegramFileUrl(ctx, fileId);
    const parseResult = await parseFoodFromPhoto(
      trimmedCaption
        ? {
            imageUrl,
            caption: trimmedCaption,
          }
        : {
            imageUrl,
          },
    );
    const parsedFood = parseResult.parsed;

    await recordFoodAiUsage({
      userId: user.id,
      type: "PHOTO_PARSE",
      model: parseResult.model,
      inputTokens: parseResult.inputTokens,
      outputTokens: parseResult.outputTokens,
      totalTokens: parseResult.totalTokens,
      wasSuccessful: true,
    });

    const draftMeal = setDraftMeal(
      telegramUserIdText,
      trimmedCaption
        ? {
            kind: "photo",
            fileId,
            caption: trimmedCaption,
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
    await replyWithDraftReview(ctx, parsedFood, draftMeal.id);
  } catch (error: unknown) {
    logger.error("Photo processing failed", {
      event: "photo.processing.failed",
      error,
      telegramUserId,
      fileId,
    });

    const usageMetadata = getFoodParserUsageMetadata(error);

    if (usageMetadata) {
      await recordFoodAiUsage({
        userId: user.id,
        type: "PHOTO_PARSE",
        ...usageMetadata,
        wasSuccessful: false,
      });
    }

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
  const trimmedCorrectionText = correctionText.trim();

  if (isFoodInputTooLong(trimmedCorrectionText)) {
    await ctx.reply(FOOD_INPUT_TOO_LONG_MESSAGE);
    return "completed";
  }

  if (clearExpiredDraftMeal(telegramUserIdText)) {
    return "expired";
  }

  const draftMeal = getDraftMeal(telegramUserIdText);

  if (!draftMeal || draftMeal.data.correctionUsed) {
    clearSessionMode(telegramUserIdText);
    return "missing";
  }

  if (
    !(await ensureUsageAllowed(
      ctx,
      telegramUserIdText,
      telegramUserId,
      "correction",
      async () => {
        clearSessionMode(telegramUserIdText);
        await ctx.reply(CORRECTION_USAGE_LIMIT_REACHED_MESSAGE, {
          reply_markup: buildDraftMealFinalKeyboard(draftMeal.id),
        });
      },
    ))
  ) {
    return "completed";
  }

  const loadingMessage = await ctx.reply(ANALYSIS_LOADING_MESSAGE);
  const user = await getOrCreateUser(telegramUserIdText);

  try {
    const parseResult =
      draftMeal.data.kind === "text"
        ? await parseFoodFromText(
            draftMeal.data.text,
            trimmedCorrectionText,
            draftMeal.data.parsed,
          )
        : await parseFoodFromPhoto({
            imageUrl: await getTelegramFileUrl(ctx, draftMeal.data.fileId),
            ...(draftMeal.data.caption ? { caption: draftMeal.data.caption } : {}),
            correctionText: trimmedCorrectionText,
            previousEstimate: draftMeal.data.parsed,
          });
    const parsedFood = parseResult.parsed;

    await recordFoodAiUsage({
      userId: user.id,
      type: "CORRECTION",
      model: parseResult.model,
      inputTokens: parseResult.inputTokens,
      outputTokens: parseResult.outputTokens,
      totalTokens: parseResult.totalTokens,
      wasSuccessful: true,
    });

    const correctedDraftMeal = setDraftMeal(
      telegramUserIdText,
      draftMeal.data.kind === "text"
        ? {
            kind: "text",
            text: draftMeal.data.text,
            parsed: parsedFood,
            correctionText: trimmedCorrectionText,
            correctionUsed: true,
          }
        : draftMeal.data.caption
          ? {
              kind: "photo",
              fileId: draftMeal.data.fileId,
              caption: draftMeal.data.caption,
              parsed: parsedFood,
              correctionText: trimmedCorrectionText,
              correctionUsed: true,
            }
          : {
              kind: "photo",
              fileId: draftMeal.data.fileId,
              parsed: parsedFood,
              correctionText: trimmedCorrectionText,
              correctionUsed: true,
            },
    );

    await deleteLoadingMessage(ctx, loadingMessage.chat.id, loadingMessage.message_id);
    await replyWithDraftFinalReview(ctx, parsedFood, correctedDraftMeal.id);
    return "completed";
  } catch (error: unknown) {
    logger.error("AI correction parsing failed", {
      event: "ai.correction.parsing.failed",
      error,
      telegramUserId,
      source: draftMeal.data.kind,
    });

    const usageMetadata = getFoodParserUsageMetadata(error);

    if (usageMetadata) {
      await recordFoodAiUsage({
        userId: user.id,
        type: "CORRECTION",
        ...usageMetadata,
        wasSuccessful: false,
      });
    }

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

  setMealMetadataSession(
    telegramUserIdText,
    completedMeal.id,
    completedMeal.mealType ? "metadata_day" : "metadata_type",
  );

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
  const replyText = getMealMetadataPromptMessage(meal);

  if (keyboard) {
    await ctx.reply(replyText, {
      reply_markup: keyboard,
    });
    return;
  }

  await ctx.reply(replyText);
};

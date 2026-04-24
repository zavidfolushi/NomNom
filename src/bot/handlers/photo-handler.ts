import type { BotContext } from "@/bot/create-bot.js";
import { promptTimezoneSelection } from "@/bot/handlers/profile-onboarding-handler.js";
import { buildMainMenuKeyboard } from "@/bot/helpers/menu-keyboard.js";
import { processFoodPhotoInput } from "@/bot/helpers/process-food-input.js";
import {
  getConversationState,
  setPendingAction,
} from "@/bot/helpers/session-state.js";
import {
  BUTTON_INPUT_REQUIRED_MESSAGE,
  IDLE_INPUT_MESSAGE,
  INVALID_FOOD_INPUT_MESSAGE,
  MULTI_PHOTO_UNSUPPORTED_MESSAGE,
  PHOTO_PROCESSING_FALLBACK_MESSAGE,
  TIMEZONE_REQUIRED_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
import {
  isUnsupportedMultiPhotoInput,
  isValidPhotoCaption,
} from "@/bot/helpers/food-input-guard.js";
import { logger } from "@/lib/logger.js";
import { getUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

const rejectedMediaGroupIds = new Set<string>();
const MEDIA_GROUP_REJECTION_TTL_MS = 60 * 1000;

const replyWithPhotoFallback = async (ctx: BotContext): Promise<void> => {
  await ctx.reply(PHOTO_PROCESSING_FALLBACK_MESSAGE);
};

const rejectUnsupportedMultiPhotoInput = async (
  ctx: BotContext,
  mediaGroupId: string,
): Promise<void> => {
  if (rejectedMediaGroupIds.has(mediaGroupId)) {
    return;
  }

  rejectedMediaGroupIds.add(mediaGroupId);
  setTimeout(() => {
    rejectedMediaGroupIds.delete(mediaGroupId);
  }, MEDIA_GROUP_REJECTION_TTL_MS);

  await ctx.reply(MULTI_PHOTO_UNSUPPORTED_MESSAGE);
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

  const caption = message.caption?.trim();
  const telegramUserId = message.from?.id;

  if (!telegramUserId) {
    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  const telegramUserIdText = String(telegramUserId);
  const state = getConversationState(telegramUserIdText);

  if (state.flow !== "food_input" || state.step !== "awaiting_food") {
    if (state.flow !== "idle") {
      await ctx.reply(BUTTON_INPUT_REQUIRED_MESSAGE);
      return;
    }

    await ctx.reply(IDLE_INPUT_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  const mediaGroupId = message.media_group_id;

  if (isUnsupportedMultiPhotoInput(mediaGroupId)) {
    await rejectUnsupportedMultiPhotoInput(ctx, mediaGroupId);
    return;
  }

  logger.info("Telegram photo message received", {
    event: "telegram.photo.received",
    telegramUserId,
    fileId: largestPhoto.file_id,
    caption: caption ?? "",
    photoCount: photos.length,
  });

  if (!isValidPhotoCaption(caption)) {
    await ctx.reply(INVALID_FOOD_INPUT_MESSAGE);
    return;
  }

  try {
    const user = await getOrCreateUser(telegramUserIdText);
    const profile = await getUserProfile(user.id);

    if (!profile?.timezone) {
      setPendingAction(telegramUserIdText, {
        type: "food_input",
        payload: caption
          ? {
              kind: "photo",
              fileId: largestPhoto.file_id,
              caption,
            }
          : {
              kind: "photo",
              fileId: largestPhoto.file_id,
            },
      });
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

  await processFoodPhotoInput(
    ctx,
    telegramUserIdText,
    telegramUserId,
    largestPhoto.file_id,
    caption,
  );
};

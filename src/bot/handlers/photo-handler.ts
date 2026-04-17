import type { BotContext } from "../create-bot.js";
import { buildPhotoReply, PHOTO_PROCESSING_FALLBACK_MESSAGE } from "../messages.js";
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

  logger.info("Telegram photo message received", {
    event: "telegram.photo.received",
    telegramUserId: message.from?.id,
    fileId: largestPhoto.file_id,
    caption,
    photoCount: photos.length,
  });

  await ctx.reply(buildPhotoReply(largestPhoto.file_id, caption));
};

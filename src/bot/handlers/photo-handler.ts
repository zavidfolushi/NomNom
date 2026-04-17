import type { BotContext } from "../create-bot.js";

const NO_CAPTION_TEXT = "Опис: немає";

const buildPhotoReply = (fileId: string, caption: string | undefined): string => {
  const captionText = caption ? `Опис: ${caption}` : NO_CAPTION_TEXT;

  return ["Фото отримано.", "", `file_id: ${fileId}`, captionText].join("\n");
};

export const handlePhoto = async (ctx: BotContext): Promise<void> => {
  const photos = ctx.message?.photo;

  if (!photos?.length) {
    return;
  }

  const largestPhoto = photos.at(-1);

  if (!largestPhoto) {
    return;
  }

  await ctx.reply(buildPhotoReply(largestPhoto.file_id, ctx.message?.caption));
};

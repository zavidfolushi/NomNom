import type { BotContext } from "@/bot/create-bot.js";
import { logger } from "@/lib/logger.js";

export const deleteLoadingMessage = async (
  ctx: BotContext,
  chatId: number | string,
  messageId: number,
): Promise<void> => {
  try {
    await ctx.api.deleteMessage(chatId, messageId);
  } catch (error: unknown) {
    logger.info("Telegram loading message delete failed", {
      event: "telegram.loading_message.delete_failed",
      error,
      chatId,
      messageId,
    });
  }
};

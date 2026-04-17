import type { BotContext } from "../create-bot.js";
import { logger } from "../../lib/logger.js";

const TELEGRAM_FILE_BASE_URL = "https://api.telegram.org/file/bot";

const getBotToken = (): string => {
  const token = process.env.BOT_TOKEN;

  if (token) {
    return token;
  }

  throw new Error("Missing required environment variable: BOT_TOKEN");
};

export const getTelegramFileUrl = async (
  ctx: BotContext,
  fileId: string,
): Promise<string> => {
  const file = await ctx.api.getFile(fileId);

  if (!file.file_path) {
    throw new Error("Telegram file path is missing");
  }

  logger.info("Telegram photo URL resolved", {
    event: "telegram.photo.url.resolved",
    fileId,
  });

  return `${TELEGRAM_FILE_BASE_URL}${getBotToken()}/${file.file_path}`;
};

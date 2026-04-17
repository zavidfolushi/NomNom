import { Bot, type BotError, type Context } from "grammy";

import { registerHandlers } from "@/bot/register-handlers.js";
import { logger } from "@/lib/logger.js";

export type BotContext = Context;

export const createBot = (token: string): Bot<BotContext> => {
  const bot = new Bot<BotContext>(token);

  registerHandlers(bot);

  bot.catch((error: BotError<BotContext>) => {
    logger.error("Telegram bot update failed", {
      error: error.error,
      updateId: error.ctx.update.update_id,
    });
  });

  return bot;
};

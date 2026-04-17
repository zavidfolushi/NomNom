import type { Bot } from "grammy";

import type { BotContext } from "@/bot/create-bot.js";
import { handlePhoto } from "@/bot/handlers/photo-handler.js";
import { handleStart } from "@/bot/handlers/start-handler.js";
import { handleText } from "@/bot/handlers/text-handler.js";

export const registerHandlers = (bot: Bot<BotContext>): void => {
  bot.command("start", handleStart);
  bot.on("message:photo", handlePhoto);
  bot.on("message:text", handleText);
};

import type { Bot } from "grammy";

import type { BotContext } from "./create-bot.js";
import { handlePhoto } from "./handlers/photo-handler.js";
import { handleStart } from "./handlers/start-handler.js";
import { handleText } from "./handlers/text-handler.js";

export const registerHandlers = (bot: Bot<BotContext>): void => {
  bot.command("start", handleStart);
  bot.on("message:photo", handlePhoto);
  bot.on("message:text", handleText);
};

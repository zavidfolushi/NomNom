import type { Bot } from "grammy";

import type { BotContext } from "@/bot/create-bot.js";
import {
  handleDraftMealCallback,
  handleMealMetadataCallback,
} from "@/bot/handlers/meal-callback-handler.js";
import { handleMenuCallback } from "@/bot/handlers/menu-callback-handler.js";
import { handlePhoto } from "@/bot/handlers/photo-handler.js";
import { handleProfileCallback } from "@/bot/handlers/profile-onboarding-handler.js";
import {
  handleMenuCommand,
  handleStopCommand,
} from "@/bot/handlers/session-command-handler.js";
import { handleStart } from "@/bot/handlers/start-handler.js";
import { handleText } from "@/bot/handlers/text-handler.js";

export const registerHandlers = (bot: Bot<BotContext>): void => {
  bot.command("start", handleStart);
  bot.command("menu", handleMenuCommand);
  bot.command("stop", handleStopCommand);
  bot.callbackQuery(/^(menu|stats|settings):/, handleMenuCallback);
  bot.callbackQuery(/^profile:/, handleProfileCallback);
  bot.callbackQuery(/^draft_meal:/, handleDraftMealCallback);
  bot.callbackQuery(/^meal_(type|day):/, handleMealMetadataCallback);
  bot.on("message:photo", handlePhoto);
  bot.on("message:text", handleText);
};

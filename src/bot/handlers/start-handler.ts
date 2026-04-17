import type { BotContext } from "@/bot/create-bot.js";
import { START_MESSAGE } from "@/bot/messages.js";

export const handleStart = async (ctx: BotContext): Promise<void> => {
  await ctx.reply(START_MESSAGE);
};

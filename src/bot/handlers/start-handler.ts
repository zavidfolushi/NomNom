import type { BotContext } from "../create-bot.js";
import { START_MESSAGE } from "../messages.js";

export const handleStart = async (ctx: BotContext): Promise<void> => {
  await ctx.reply(START_MESSAGE);
};

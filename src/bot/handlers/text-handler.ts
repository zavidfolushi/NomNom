import type { BotContext } from "../create-bot.js";
import { buildTextReply } from "../messages.js";

export const handleText = async (ctx: BotContext): Promise<void> => {
  const text = ctx.message?.text;

  if (!text) {
    return;
  }

  await ctx.reply(buildTextReply(text));
};

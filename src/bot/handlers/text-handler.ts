import type { BotContext } from "../create-bot.js";

const buildTextReply = (text: string): string => {
  return ["Текст отримано.", "", `Ти написав: ${text}`].join("\n");
};

export const handleText = async (ctx: BotContext): Promise<void> => {
  const text = ctx.message?.text;

  if (!text) {
    return;
  }

  await ctx.reply(buildTextReply(text));
};

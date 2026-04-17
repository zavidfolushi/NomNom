import type { BotContext } from "@/bot/create-bot.js";
import { sendStartMessage } from "@/bot/helpers/ready-message.js";

export const handleStart = async (ctx: BotContext): Promise<void> => {
  const telegramUserId = ctx.from?.id;

  if (!telegramUserId) {
    return;
  }

  await sendStartMessage(ctx, String(telegramUserId));
};

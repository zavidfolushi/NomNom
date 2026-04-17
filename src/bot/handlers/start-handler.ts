import type { BotContext } from "@/bot/create-bot.js";
import { buildMainMenuKeyboard } from "@/bot/helpers/menu-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import { clearSessionMode } from "@/bot/helpers/session-state.js";
import { START_MESSAGE } from "@/bot/messages.js";

export const handleStart = async (ctx: BotContext): Promise<void> => {
  const telegramUserId = ctx.from?.id;

  if (!telegramUserId) {
    return;
  }

  const telegramUserIdText = String(telegramUserId);

  clearSessionMode(telegramUserIdText);
  await deleteStoredHelperMessage(ctx, telegramUserIdText);

  await ctx.reply(START_MESSAGE, {
    reply_markup: buildMainMenuKeyboard(),
  });
};

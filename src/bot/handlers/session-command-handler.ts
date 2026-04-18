import type { BotContext } from "@/bot/create-bot.js";
import {
  buildMainMenuKeyboard,
  buildStartAgainKeyboard,
} from "@/bot/helpers/menu-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import { clearSessionMode } from "@/bot/helpers/session-state.js";
import {
  FINISH_SESSION_MESSAGE,
  MAIN_MENU_MESSAGE,
} from "@/bot/messages.js";

const getTelegramUserId = (ctx: BotContext): string | null => {
  const telegramUserId = ctx.from?.id;

  return telegramUserId ? String(telegramUserId) : null;
};

export const handleMenuCommand = async (ctx: BotContext): Promise<void> => {
  const telegramUserId = getTelegramUserId(ctx);

  if (!telegramUserId) {
    return;
  }

  clearSessionMode(telegramUserId);
  await deleteStoredHelperMessage(ctx, telegramUserId);

  await ctx.reply(MAIN_MENU_MESSAGE, {
    reply_markup: buildMainMenuKeyboard(),
  });
};

export const handleStopCommand = async (ctx: BotContext): Promise<void> => {
  const telegramUserId = getTelegramUserId(ctx);

  if (!telegramUserId) {
    return;
  }

  clearSessionMode(telegramUserId);
  await deleteStoredHelperMessage(ctx, telegramUserId);

  await ctx.reply(FINISH_SESSION_MESSAGE, {
    reply_markup: buildStartAgainKeyboard(),
  });
};

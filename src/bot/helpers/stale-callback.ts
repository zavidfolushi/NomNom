import type { BotContext } from "@/bot/create-bot.js";
import { replyWithCurrentStepPrompt } from "@/bot/helpers/current-step-prompt.js";
import { ACTION_UNAVAILABLE_MESSAGE } from "@/bot/messages.js";

export const removeCallbackKeyboard = async (
  ctx: BotContext,
): Promise<void> => {
  try {
    await ctx.editMessageReplyMarkup();
  } catch {
    // Best-effort cleanup for stale inline buttons.
  }
};

export const handleStaleCallback = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  await removeCallbackKeyboard(ctx);
  await ctx.answerCallbackQuery(ACTION_UNAVAILABLE_MESSAGE);
  await replyWithCurrentStepPrompt(ctx, telegramUserId);
};

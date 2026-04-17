import type { BotContext } from "@/bot/create-bot.js";
import {
  READY_HELPER_MESSAGE,
  START_MESSAGE,
} from "@/bot/messages.js";

type StoredHelperMessage = {
  chatId: number | string;
  messageId: number;
};

const helperMessagesByTelegramUserId = new Map<string, StoredHelperMessage>();

const storeHelperMessage = (
  telegramUserId: string,
  chatId: number | string,
  messageId: number,
): void => {
  helperMessagesByTelegramUserId.set(telegramUserId, {
    chatId,
    messageId,
  });
};

export const deleteStoredHelperMessage = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  const storedMessage = helperMessagesByTelegramUserId.get(telegramUserId);

  if (!storedMessage) {
    return;
  }

  helperMessagesByTelegramUserId.delete(telegramUserId);

  try {
    await ctx.api.deleteMessage(storedMessage.chatId, storedMessage.messageId);
  } catch {
    // Best-effort cleanup only. The helper is a UX nicety, not critical state.
  }
};

export const sendStartMessage = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  await deleteStoredHelperMessage(ctx, telegramUserId);

  const message = await ctx.reply(START_MESSAGE);
  storeHelperMessage(telegramUserId, message.chat.id, message.message_id);
};

export const sendReadyHelperMessage = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  await deleteStoredHelperMessage(ctx, telegramUserId);

  const message = await ctx.reply(READY_HELPER_MESSAGE);
  storeHelperMessage(telegramUserId, message.chat.id, message.message_id);
};

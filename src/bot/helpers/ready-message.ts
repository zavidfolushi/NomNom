import type { BotContext } from "@/bot/create-bot.js";
import { ADD_ENTRY_MESSAGE } from "@/bot/messages.js";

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

const getCallbackMessageIds = (
  ctx: BotContext,
): StoredHelperMessage | null => {
  const message = ctx.callbackQuery?.message;

  if (!message) {
    return null;
  }

  return {
    chatId: message.chat.id,
    messageId: message.message_id,
  };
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

export const sendAddEntryHelperMessage = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  await deleteStoredHelperMessage(ctx, telegramUserId);

  const message = await ctx.reply(ADD_ENTRY_MESSAGE);
  storeHelperMessage(telegramUserId, message.chat.id, message.message_id);
};

export const storeCurrentMessageAsHelper = (
  ctx: BotContext,
  telegramUserId: string,
): void => {
  const message = getCallbackMessageIds(ctx);

  if (!message) {
    return;
  }

  storeHelperMessage(telegramUserId, message.chatId, message.messageId);
};

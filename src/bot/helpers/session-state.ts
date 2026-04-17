type SessionMode = "idle" | "awaiting_food";

const sessionModeByTelegramUserId = new Map<string, SessionMode>();

export const getSessionMode = (telegramUserId: string): SessionMode => {
  return sessionModeByTelegramUserId.get(telegramUserId) ?? "idle";
};

export const setSessionMode = (
  telegramUserId: string,
  mode: SessionMode,
): void => {
  sessionModeByTelegramUserId.set(telegramUserId, mode);
};

export const clearSessionMode = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.delete(telegramUserId);
};

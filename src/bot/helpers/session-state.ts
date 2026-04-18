import type { Sex } from "@prisma/client";

type SessionMode = "idle" | "awaiting_food" | "onboarding";

const PENDING_ACTION_TTL_MS = 5 * 60 * 1000;

export type PendingFoodAction =
  | {
      type: "food_input";
      createdAt: number;
      payload: {
        kind: "text";
        text: string;
      };
    }
  | {
      type: "food_input";
      createdAt: number;
      payload: {
        kind: "photo";
        fileId: string;
        caption?: string;
      };
    };

type PendingFoodActionInput =
  | {
      type: "food_input";
      payload: {
        kind: "text";
        text: string;
      };
    }
  | {
      type: "food_input";
      payload: {
        kind: "photo";
        fileId: string;
        caption?: string;
      };
    };

export type OnboardingStep =
  | "age"
  | "sex"
  | "weightKg"
  | "heightCm"
  | "timezoneRegion"
  | "timezone";

export type ProfileDraft = {
  age?: number;
  sex?: Sex;
  weightKg?: number;
  heightCm?: number;
  timezone?: string;
};

type OnboardingSession = {
  step: OnboardingStep;
  draft: ProfileDraft;
  flow: "profile" | "timezone";
};

const sessionModeByTelegramUserId = new Map<string, SessionMode>();
const onboardingSessionByTelegramUserId = new Map<string, OnboardingSession>();
const pendingActionByTelegramUserId = new Map<string, PendingFoodAction>();

export const getSessionMode = (telegramUserId: string): SessionMode => {
  return sessionModeByTelegramUserId.get(telegramUserId) ?? "idle";
};

export const setSessionMode = (
  telegramUserId: string,
  mode: SessionMode,
): void => {
  sessionModeByTelegramUserId.set(telegramUserId, mode);
};

export const getOnboardingSession = (
  telegramUserId: string,
): OnboardingSession | null => {
  return onboardingSessionByTelegramUserId.get(telegramUserId) ?? null;
};

export const startOnboardingSession = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.set(telegramUserId, "onboarding");
  onboardingSessionByTelegramUserId.set(telegramUserId, {
    step: "age",
    draft: {},
    flow: "profile",
  });
};

export const startTimezoneSession = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.set(telegramUserId, "onboarding");
  onboardingSessionByTelegramUserId.set(telegramUserId, {
    step: "timezoneRegion",
    draft: {},
    flow: "timezone",
  });
};

export const updateOnboardingSession = (
  telegramUserId: string,
  session: OnboardingSession,
): void => {
  sessionModeByTelegramUserId.set(telegramUserId, "onboarding");
  onboardingSessionByTelegramUserId.set(telegramUserId, session);
};

export const setPendingAction = (
  telegramUserId: string,
  action: PendingFoodActionInput,
): void => {
  const createdAt = Date.now();
  const actionWithTtl: PendingFoodAction =
    action.payload.kind === "text"
      ? {
          type: action.type,
          createdAt,
          payload: action.payload,
        }
      : {
          type: action.type,
          createdAt,
          payload: action.payload,
        };

  pendingActionByTelegramUserId.set(telegramUserId, actionWithTtl);

  setTimeout(() => {
    const pendingAction = pendingActionByTelegramUserId.get(telegramUserId);

    if (pendingAction?.createdAt === actionWithTtl.createdAt) {
      pendingActionByTelegramUserId.delete(telegramUserId);
    }
  }, PENDING_ACTION_TTL_MS);
};

export const getPendingAction = (
  telegramUserId: string,
): PendingFoodAction | null => {
  const pendingAction = pendingActionByTelegramUserId.get(telegramUserId);

  if (!pendingAction) {
    return null;
  }

  if (Date.now() - pendingAction.createdAt > PENDING_ACTION_TTL_MS) {
    pendingActionByTelegramUserId.delete(telegramUserId);
    return null;
  }

  return pendingAction;
};

export const clearPendingAction = (telegramUserId: string): void => {
  pendingActionByTelegramUserId.delete(telegramUserId);
};

export const clearSessionMode = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.delete(telegramUserId);
  onboardingSessionByTelegramUserId.delete(telegramUserId);
  pendingActionByTelegramUserId.delete(telegramUserId);
};

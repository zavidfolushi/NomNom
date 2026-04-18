import type { Sex } from "@prisma/client";

type SessionMode = "idle" | "awaiting_food" | "onboarding";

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

export const clearSessionMode = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.delete(telegramUserId);
  onboardingSessionByTelegramUserId.delete(telegramUserId);
};

import type { ActivityLevel, NutritionGoal, Sex } from "@prisma/client";

import type { FoodParseResult } from "@/modules/ai/food-parser.types.js";

type SessionMode =
  | "idle"
  | "awaiting_food"
  | "awaiting_correction"
  | "onboarding"
  | "nutrition_plan";

const PENDING_ACTION_TTL_MS = 5 * 60 * 1000;
const DRAFT_MEAL_TTL_MS = 10 * 60 * 1000;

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

export type DraftMeal =
  | {
      type: "draft_meal";
      data: {
        kind: "text";
        text: string;
        parsed: FoodParseResult;
        correctionText?: string | null;
        correctionUsed: boolean;
        createdAt: number;
      };
    }
  | {
      type: "draft_meal";
      data: {
        kind: "photo";
        fileId: string;
        caption?: string;
        parsed: FoodParseResult;
        correctionText?: string | null;
        correctionUsed: boolean;
        createdAt: number;
      };
    };

export type DraftMealInput =
  | {
      kind: "text";
      text: string;
      parsed: FoodParseResult;
      correctionText?: string | null;
      correctionUsed: boolean;
    }
  | {
      kind: "photo";
      fileId: string;
      caption?: string;
      parsed: FoodParseResult;
      correctionText?: string | null;
      correctionUsed: boolean;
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

export type NutritionPlanStep = "activityLevel" | "goal";

export type NutritionPlanDraft = {
  activityLevel?: ActivityLevel;
  goal?: NutritionGoal;
};

type NutritionPlanSession = {
  step: NutritionPlanStep;
  draft: NutritionPlanDraft;
};

const sessionModeByTelegramUserId = new Map<string, SessionMode>();
const onboardingSessionByTelegramUserId = new Map<string, OnboardingSession>();
const nutritionPlanSessionByTelegramUserId = new Map<string, NutritionPlanSession>();
const pendingActionByTelegramUserId = new Map<string, PendingFoodAction>();
const draftMealByTelegramUserId = new Map<string, DraftMeal>();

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

export const getNutritionPlanSession = (
  telegramUserId: string,
): NutritionPlanSession | null => {
  return nutritionPlanSessionByTelegramUserId.get(telegramUserId) ?? null;
};

export const startNutritionPlanSession = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.set(telegramUserId, "nutrition_plan");
  nutritionPlanSessionByTelegramUserId.set(telegramUserId, {
    step: "activityLevel",
    draft: {},
  });
};

export const updateNutritionPlanSession = (
  telegramUserId: string,
  session: NutritionPlanSession,
): void => {
  sessionModeByTelegramUserId.set(telegramUserId, "nutrition_plan");
  nutritionPlanSessionByTelegramUserId.set(telegramUserId, session);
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

export const setDraftMeal = (
  telegramUserId: string,
  draftMealInput: DraftMealInput,
): DraftMeal => {
  const draftMeal: DraftMeal =
    draftMealInput.kind === "text"
      ? {
          type: "draft_meal",
          data: {
            ...draftMealInput,
            createdAt: Date.now(),
          },
        }
      : {
          type: "draft_meal",
          data: {
            ...draftMealInput,
            createdAt: Date.now(),
          },
        };

  draftMealByTelegramUserId.set(telegramUserId, draftMeal);
  return draftMeal;
};

export const getDraftMeal = (telegramUserId: string): DraftMeal | null => {
  return draftMealByTelegramUserId.get(telegramUserId) ?? null;
};

export const clearDraftMeal = (telegramUserId: string): void => {
  draftMealByTelegramUserId.delete(telegramUserId);
};

export const isDraftMealExpired = (
  draftMeal: DraftMeal,
  now = Date.now(),
): boolean => {
  return now - draftMeal.data.createdAt > DRAFT_MEAL_TTL_MS;
};

export const clearExpiredDraftMeal = (telegramUserId: string): boolean => {
  const draftMeal = draftMealByTelegramUserId.get(telegramUserId);

  if (!draftMeal || !isDraftMealExpired(draftMeal)) {
    return false;
  }

  sessionModeByTelegramUserId.delete(telegramUserId);
  draftMealByTelegramUserId.delete(telegramUserId);
  return true;
};

export const clearSessionMode = (telegramUserId: string): void => {
  sessionModeByTelegramUserId.delete(telegramUserId);
  onboardingSessionByTelegramUserId.delete(telegramUserId);
  nutritionPlanSessionByTelegramUserId.delete(telegramUserId);
  pendingActionByTelegramUserId.delete(telegramUserId);
  draftMealByTelegramUserId.delete(telegramUserId);
};

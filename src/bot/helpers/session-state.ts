import { randomUUID } from "node:crypto";

import type { ActivityLevel, NutritionGoal, Sex } from "@prisma/client";

import type { FoodParseResult } from "@/modules/ai/food-parser.types.js";

export type ConversationFlow =
  | "idle"
  | "onboarding"
  | "nutrition_plan"
  | "food_input"
  | "correction";

export type SessionMode =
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
      id: string;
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
      id: string;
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

export type OnboardingSession = {
  step: OnboardingStep;
  draft: ProfileDraft;
  flow: "profile" | "timezone";
  pendingAction?: PendingFoodAction;
};

export type NutritionPlanStep = "activityLevel" | "goal";

export type NutritionPlanDraft = {
  activityLevel?: ActivityLevel;
  goal?: NutritionGoal;
};

export type NutritionPlanSession = {
  step: NutritionPlanStep;
  draft: NutritionPlanDraft;
};

type IdleConversationState = {
  flow: "idle";
  step: null;
  data: Record<string, never>;
};

type OnboardingConversationState = {
  flow: "onboarding";
  step: OnboardingStep;
  data: OnboardingSession;
};

type NutritionPlanConversationState = {
  flow: "nutrition_plan";
  step: NutritionPlanStep;
  data: NutritionPlanSession;
};

type FoodInputConversationState = {
  flow: "food_input";
  step: "awaiting_food" | "review_draft" | "metadata_type" | "metadata_day";
  data: {
    draftMeal?: DraftMeal;
    savedMealId?: string;
  };
};

type CorrectionConversationState = {
  flow: "correction";
  step: "correction_text";
  data: {
    draftMeal: DraftMeal;
  };
};

export type ConversationState =
  | IdleConversationState
  | OnboardingConversationState
  | NutritionPlanConversationState
  | FoodInputConversationState
  | CorrectionConversationState;

const conversationStateByTelegramUserId = new Map<string, ConversationState>();

const getIdleState = (): IdleConversationState => ({
  flow: "idle",
  step: null,
  data: {},
});

export const getConversationState = (
  telegramUserId: string,
): ConversationState => {
  return conversationStateByTelegramUserId.get(telegramUserId) ?? getIdleState();
};

const setConversationState = (
  telegramUserId: string,
  state: ConversationState,
): void => {
  conversationStateByTelegramUserId.set(telegramUserId, state);
};

const getPendingActionFromState = (
  state: ConversationState,
): PendingFoodAction | undefined => {
  if (state.flow !== "onboarding") {
    return undefined;
  }

  return state.data.pendingAction;
};

export const getSessionMode = (telegramUserId: string): SessionMode => {
  const state = getConversationState(telegramUserId);

  if (state.flow === "food_input") {
    return state.step === "awaiting_food" ? "awaiting_food" : "idle";
  }

  if (state.flow === "correction") {
    return "awaiting_correction";
  }

  return state.flow;
};

export const setSessionMode = (
  telegramUserId: string,
  mode: SessionMode,
): void => {
  if (mode === "idle") {
    clearSessionMode(telegramUserId);
    return;
  }

  if (mode === "awaiting_food") {
    setConversationState(telegramUserId, {
      flow: "food_input",
      step: "awaiting_food",
      data: {},
    });
    return;
  }

  if (mode === "awaiting_correction") {
    const draftMeal = getDraftMeal(telegramUserId);

    if (!draftMeal) {
      return;
    }

    setConversationState(telegramUserId, {
      flow: "correction",
      step: "correction_text",
      data: {
        draftMeal,
      },
    });
    return;
  }

  if (mode === "onboarding") {
    startOnboardingSession(telegramUserId);
    return;
  }

  startNutritionPlanSession(telegramUserId);
};

export const getOnboardingSession = (
  telegramUserId: string,
): OnboardingSession | null => {
  const state = getConversationState(telegramUserId);

  return state.flow === "onboarding" ? state.data : null;
};

export const startOnboardingSession = (telegramUserId: string): void => {
  setConversationState(telegramUserId, {
    flow: "onboarding",
    step: "age",
    data: {
      step: "age",
      draft: {},
      flow: "profile",
    },
  });
};

export const startTimezoneSession = (telegramUserId: string): void => {
  const pendingAction = getPendingActionFromState(
    getConversationState(telegramUserId),
  );

  setConversationState(telegramUserId, {
    flow: "onboarding",
    step: "timezoneRegion",
    data: {
      step: "timezoneRegion",
      draft: {},
      flow: "timezone",
      ...(pendingAction ? { pendingAction } : {}),
    },
  });
};

export const updateOnboardingSession = (
  telegramUserId: string,
  session: OnboardingSession,
): void => {
  setConversationState(telegramUserId, {
    flow: "onboarding",
    step: session.step,
    data: session,
  });
};

export const getNutritionPlanSession = (
  telegramUserId: string,
): NutritionPlanSession | null => {
  const state = getConversationState(telegramUserId);

  return state.flow === "nutrition_plan" ? state.data : null;
};

export const startNutritionPlanSession = (telegramUserId: string): void => {
  setConversationState(telegramUserId, {
    flow: "nutrition_plan",
    step: "activityLevel",
    data: {
      step: "activityLevel",
      draft: {},
    },
  });
};

export const updateNutritionPlanSession = (
  telegramUserId: string,
  session: NutritionPlanSession,
): void => {
  setConversationState(telegramUserId, {
    flow: "nutrition_plan",
    step: session.step,
    data: session,
  });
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
  const state = getConversationState(telegramUserId);

  if (state.flow === "onboarding") {
    updateOnboardingSession(telegramUserId, {
      ...state.data,
      pendingAction: actionWithTtl,
    });
  } else {
    setConversationState(telegramUserId, {
      flow: "onboarding",
      step: "timezoneRegion",
      data: {
        step: "timezoneRegion",
        draft: {},
        flow: "timezone",
        pendingAction: actionWithTtl,
      },
    });
  }

  setTimeout(() => {
    const pendingAction = getPendingAction(telegramUserId);

    if (pendingAction?.createdAt === actionWithTtl.createdAt) {
      clearPendingAction(telegramUserId);
    }
  }, PENDING_ACTION_TTL_MS);
};

export const getPendingAction = (
  telegramUserId: string,
): PendingFoodAction | null => {
  const state = getConversationState(telegramUserId);
  const pendingAction = getPendingActionFromState(state);

  if (!pendingAction) {
    return null;
  }

  if (Date.now() - pendingAction.createdAt > PENDING_ACTION_TTL_MS) {
    clearPendingAction(telegramUserId);
    return null;
  }

  return pendingAction;
};

export const clearPendingAction = (telegramUserId: string): void => {
  const state = getConversationState(telegramUserId);

  if (state.flow !== "onboarding") {
    return;
  }

  const { pendingAction: _pendingAction, ...session } = state.data;
  updateOnboardingSession(telegramUserId, session);
};

export const setDraftMeal = (
  telegramUserId: string,
  draftMealInput: DraftMealInput,
): DraftMeal => {
  const draftMeal: DraftMeal =
    draftMealInput.kind === "text"
      ? {
          id: randomUUID(),
          type: "draft_meal",
          data: {
            ...draftMealInput,
            createdAt: Date.now(),
          },
        }
      : {
          id: randomUUID(),
          type: "draft_meal",
          data: {
            ...draftMealInput,
            createdAt: Date.now(),
          },
        };

  setConversationState(telegramUserId, {
    flow: "food_input",
    step: "review_draft",
    data: {
      draftMeal,
    },
  });
  return draftMeal;
};

export const getDraftMeal = (telegramUserId: string): DraftMeal | null => {
  const state = getConversationState(telegramUserId);

  if (state.flow === "food_input" || state.flow === "correction") {
    return state.data.draftMeal ?? null;
  }

  return null;
};

export const clearDraftMeal = (telegramUserId: string): void => {
  const state = getConversationState(telegramUserId);

  if (state.flow !== "food_input" && state.flow !== "correction") {
    return;
  }

  clearSessionMode(telegramUserId);
};

export const setMealMetadataSession = (
  telegramUserId: string,
  mealId: string,
  step: Extract<FoodInputConversationState["step"], "metadata_type" | "metadata_day">,
): void => {
  const draftMeal = getDraftMeal(telegramUserId) ?? undefined;

  setConversationState(telegramUserId, {
    flow: "food_input",
    step,
    data: {
      ...(draftMeal ? { draftMeal } : {}),
      savedMealId: mealId,
    },
  });
};

export const isDraftMealExpired = (
  draftMeal: DraftMeal,
  now = Date.now(),
): boolean => {
  return now - draftMeal.data.createdAt > DRAFT_MEAL_TTL_MS;
};

export const clearExpiredDraftMeal = (telegramUserId: string): boolean => {
  const draftMeal = getDraftMeal(telegramUserId);

  if (!draftMeal || !isDraftMealExpired(draftMeal)) {
    return false;
  }

  clearSessionMode(telegramUserId);
  return true;
};

export const clearSessionMode = (telegramUserId: string): void => {
  conversationStateByTelegramUserId.set(telegramUserId, getIdleState());
};

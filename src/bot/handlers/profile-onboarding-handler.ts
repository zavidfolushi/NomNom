import { Sex } from "@prisma/client";

import type { BotContext } from "@/bot/create-bot.js";
import {
  buildMainMenuKeyboard,
  buildNutritionActivityKeyboard,
  buildNutritionGoalKeyboard,
  buildNutritionPlanProfileRequiredKeyboard,
  buildNutritionPlanIntroKeyboard,
  buildProfileSexKeyboard,
  buildTimezoneKeyboard,
  buildTimezoneRegionKeyboard,
  parseNutritionActivityLevel,
  parseNutritionGoal,
  PROFILE_CALLBACK_PREFIX,
  TIMEZONE_BACK_ACTION,
  type ProfileAction,
} from "@/bot/helpers/menu-keyboard.js";
import { processPendingFoodAction } from "@/bot/helpers/process-food-input.js";
import {
  handleStaleCallback,
} from "@/bot/helpers/stale-callback.js";
import {
  clearPendingAction,
  clearSessionMode,
  getConversationState,
  getOnboardingSession,
  getNutritionPlanSession,
  getPendingAction,
  startOnboardingSession,
  startNutritionPlanSession,
  startTimezoneSession,
  updateNutritionPlanSession,
  updateOnboardingSession,
  type OnboardingStep,
  type ProfileDraft,
} from "@/bot/helpers/session-state.js";
import {
  MAIN_MENU_MESSAGE,
  MEAL_METADATA_UNAVAILABLE_MESSAGE,
  NUTRITION_ACTIVITY_QUESTION,
  NUTRITION_GOAL_QUESTION,
  NUTRITION_PLAN_INTRO_MESSAGE,
  NUTRITION_PLAN_PROFILE_REQUIRED_MESSAGE,
  PROFILE_AGE_QUESTION,
  PROFILE_HEIGHT_QUESTION,
  PROFILE_INVALID_AGE_MESSAGE,
  PROFILE_INVALID_HEIGHT_MESSAGE,
  PROFILE_INVALID_SEX_MESSAGE,
  PROFILE_INVALID_WEIGHT_MESSAGE,
  PROFILE_ONBOARDING_SKIPPED_MESSAGE,
  PROFILE_SEX_QUESTION,
  PROFILE_WEIGHT_QUESTION,
  TIMEZONE_SET_MESSAGE,
  TIMEZONE_REGION_QUESTION,
  TIMEZONE_CITY_QUESTION,
} from "@/bot/messages.js";
import { logger } from "@/lib/logger.js";
import {
  isValidTimezone,
  TIMEZONE_OPTIONS_BY_REGION,
  type TimezoneRegion,
} from "@/lib/timezone.js";
import {
  completeUserProfile,
  getUserProfile,
  updateUserTimezone,
} from "@/modules/users/profile.service.js";
import { hasRequiredNutritionProfileFields } from "@/modules/users/profile.formatter.js";
import {
  formatActivityLevelLabel,
  formatNutritionGoalLabel,
  formatNutritionPlanCompletedMessage,
} from "@/modules/users/nutrition-plan.formatter.js";
import { completeNutritionPlan } from "@/modules/users/nutrition-plan.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

type ProfileCallbackAction =
  | {
      kind: "start";
    }
  | {
      kind: "skip";
    }
  | {
      kind: "sex";
      sex: Sex;
    }
  | {
      kind: "timezoneRegion";
      region: TimezoneRegion;
    }
  | {
      kind: "timezone";
      timezone: string;
    }
  | {
      kind: "timezoneBack";
    }
  | {
      kind: "nutritionStart";
    }
  | {
      kind: "nutritionSkip";
    }
  | {
      kind: "nutritionActivity";
      activityLevel: NonNullable<ReturnType<typeof parseNutritionActivityLevel>>;
    }
  | {
      kind: "nutritionGoal";
      goal: NonNullable<ReturnType<typeof parseNutritionGoal>>;
    };

const parseProfileAction = (value: string): ProfileAction | null => {
  switch (value) {
    case "START":
    case "SKIP":
    case "SEX_MALE":
    case "SEX_FEMALE":
    case "NUTRITION_START":
    case "NUTRITION_SKIP":
    case "NUTRITION_ACTIVITY_LOW":
    case "NUTRITION_ACTIVITY_MODERATE":
    case "NUTRITION_ACTIVITY_MEDIUM":
    case "NUTRITION_ACTIVITY_HIGH":
    case "NUTRITION_GOAL_MAINTENANCE":
    case "NUTRITION_GOAL_WEIGHT_LOSS":
    case "NUTRITION_GOAL_MUSCLE_GAIN":
    case "TIMEZONE_BACK":
      return value;
    default:
      return null;
  }
};

const parseProfileCallbackAction = (data: string): ProfileCallbackAction | null => {
  const [prefix, value] = data.split(":");

  if (prefix !== PROFILE_CALLBACK_PREFIX || !value) {
    return null;
  }

  if (value.startsWith("TIMEZONE_REGION_")) {
    const region = value.replace("TIMEZONE_REGION_", "");

    switch (region) {
      case "EUROPE":
      case "ASIA":
      case "AFRICA_MIDDLE_EAST":
      case "AMERICA":
      case "OCEANIA":
        return { kind: "timezoneRegion", region };
      default:
        return null;
    }
  }

  if (value === TIMEZONE_BACK_ACTION) {
    return { kind: "timezoneBack" };
  }

  if (value.startsWith("TIMEZONE_")) {
    const timezone = value.replace("TIMEZONE_", "");

    return isValidTimezone(timezone) ? { kind: "timezone", timezone } : null;
  }

  const action = parseProfileAction(value);

  if (!action) {
    return null;
  }

  if (action === "START") {
    return { kind: "start" };
  }

  if (action === "SKIP") {
    return { kind: "skip" };
  }

  if (action === "NUTRITION_START") {
    return { kind: "nutritionStart" };
  }

  if (action === "NUTRITION_SKIP") {
    return { kind: "nutritionSkip" };
  }

  if (action === TIMEZONE_BACK_ACTION) {
    return { kind: "timezoneBack" };
  }

  const activityLevel = parseNutritionActivityLevel(action);

  if (activityLevel) {
    return { kind: "nutritionActivity", activityLevel };
  }

  const goal = parseNutritionGoal(action);

  if (goal) {
    return { kind: "nutritionGoal", goal };
  }

  return {
    kind: "sex",
    sex: action === "SEX_MALE" ? Sex.MALE : Sex.FEMALE,
  };
};

const parseIntegerInRange = (
  value: string,
  min: number,
  max: number,
): number | null => {
  const trimmedValue = value.trim();

  if (!/^\d+$/.test(trimmedValue)) {
    return null;
  }

  const parsedValue = Number.parseInt(trimmedValue, 10);

  if (parsedValue < min || parsedValue > max) {
    return null;
  }

  return parsedValue;
};

const parseNumberInRange = (
  value: string,
  min: number,
  max: number,
): number | null => {
  const normalizedValue = value.trim().replace(",", ".");

  if (!/^\d+(\.\d+)?$/.test(normalizedValue)) {
    return null;
  }

  const parsedValue = Number.parseFloat(normalizedValue);

  if (parsedValue < min || parsedValue > max) {
    return null;
  }

  return parsedValue;
};

const getNextStep = (step: OnboardingStep): OnboardingStep | null => {
  switch (step) {
    case "age":
      return "sex";
    case "sex":
      return "weightKg";
    case "weightKg":
      return "heightCm";
    case "heightCm":
      return "timezoneRegion";
    case "timezoneRegion":
      return "timezone";
    case "timezone":
      return null;
  }
};

const formatCompletedStepMessage = (question: string, answer: string): string => {
  return [question, `✅ ${answer}`].join("\n");
};

const formatSexLabel = (sex: Sex): string => {
  return sex === Sex.MALE ? "Чоловіча" : "Жіноча";
};

const formatTimezoneLabel = (timezone: string): string => {
  for (const options of Object.values(TIMEZONE_OPTIONS_BY_REGION)) {
    const option = options.find((item) => item.timezone === timezone);

    if (option) {
      return option.label;
    }
  }

  return timezone;
};

const askStepQuestion = async (
  ctx: BotContext,
  step: OnboardingStep,
): Promise<void> => {
  if (step === "age") {
    await ctx.reply(PROFILE_AGE_QUESTION);
    return;
  }

  if (step === "sex") {
    await ctx.reply(PROFILE_SEX_QUESTION, {
      reply_markup: buildProfileSexKeyboard(),
    });
    return;
  }

  if (step === "weightKg") {
    await ctx.reply(PROFILE_WEIGHT_QUESTION);
    return;
  }

  if (step === "heightCm") {
    await ctx.reply(PROFILE_HEIGHT_QUESTION);
    return;
  }

  await ctx.reply(TIMEZONE_REGION_QUESTION, {
    reply_markup: buildTimezoneRegionKeyboard(),
  });
};

const editToStepQuestion = async (
  ctx: BotContext,
  step: OnboardingStep,
): Promise<void> => {
  if (step === "age") {
    await ctx.editMessageText(PROFILE_AGE_QUESTION);
    return;
  }

  if (step === "sex") {
    await ctx.editMessageText(PROFILE_SEX_QUESTION, {
      reply_markup: buildProfileSexKeyboard(),
    });
    return;
  }

  if (step === "weightKg") {
    await ctx.editMessageText(PROFILE_WEIGHT_QUESTION);
    return;
  }

  if (step === "heightCm") {
    await ctx.editMessageText(PROFILE_HEIGHT_QUESTION);
    return;
  }

  await ctx.editMessageText(TIMEZONE_REGION_QUESTION, {
    reply_markup: buildTimezoneRegionKeyboard(),
  });
};

const isCompleteDraft = (
  draft: ProfileDraft,
): draft is Required<ProfileDraft> => {
  return (
    draft.age !== undefined &&
    draft.sex !== undefined &&
    draft.weightKg !== undefined &&
    draft.heightCm !== undefined &&
    draft.timezone !== undefined
  );
};

const completeProfileFlow = async (
  ctx: BotContext,
  telegramUserId: string,
  draft: ProfileDraft,
): Promise<void> => {
  if (!isCompleteDraft(draft)) {
    logger.error("Profile draft incomplete", {
      event: "profile.draft.incomplete",
      telegramUserId,
      draft,
    });
    await ctx.reply(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const user = await getOrCreateUser(telegramUserId);
  await completeUserProfile(user.id, draft);
  clearSessionMode(telegramUserId);

  await ctx.reply(NUTRITION_PLAN_INTRO_MESSAGE, {
    reply_markup: buildNutritionPlanIntroKeyboard(),
  });
};

const completeNutritionPlanFlow = async (
  ctx: BotContext,
  telegramUserId: string,
  goal: NonNullable<ReturnType<typeof parseNutritionGoal>>,
): Promise<void> => {
  const session = getNutritionPlanSession(telegramUserId);

  if (!session?.draft.activityLevel) {
    return;
  }

  const user = await getOrCreateUser(telegramUserId);
  const profile = await completeNutritionPlan(user.id, {
    activityLevel: session.draft.activityLevel,
    goal,
  });

  if (!profile) {
    return;
  }

  clearSessionMode(telegramUserId);
  await ctx.reply(formatNutritionPlanCompletedMessage(profile));
  await ctx.reply(MAIN_MENU_MESSAGE, {
    reply_markup: buildMainMenuKeyboard(),
  });
};

export const promptTimezoneSelection = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  startTimezoneSession(telegramUserId);
  await ctx.reply(TIMEZONE_REGION_QUESTION, {
    reply_markup: buildTimezoneRegionKeyboard(),
  });
};

export const handleProfileTextInput = async (
  ctx: BotContext,
  telegramUserId: string,
  text: string,
): Promise<void> => {
  const session = getOnboardingSession(telegramUserId);

  if (!session) {
    return;
  }

  if (session.step === "sex") {
    await ctx.reply(PROFILE_INVALID_SEX_MESSAGE);
    return;
  }

  if (session.step === "age") {
    const age = parseIntegerInRange(text, 10, 100);

    if (age === null) {
      await ctx.reply(PROFILE_INVALID_AGE_MESSAGE);
      return;
    }

    updateOnboardingSession(telegramUserId, {
      step: "sex",
      flow: session.flow,
      draft: {
        ...session.draft,
        age,
      },
    });
    await askStepQuestion(ctx, "sex");
    return;
  }

  if (session.step === "weightKg") {
    const weightKg = parseNumberInRange(text, 25, 300);

    if (weightKg === null) {
      await ctx.reply(PROFILE_INVALID_WEIGHT_MESSAGE);
      return;
    }

    updateOnboardingSession(telegramUserId, {
      step: "heightCm",
      flow: session.flow,
      draft: {
        ...session.draft,
        weightKg,
      },
    });
    await askStepQuestion(ctx, "heightCm");
    return;
  }

  if (session.step === "heightCm") {
    const heightCm = parseIntegerInRange(text, 100, 250);

    if (heightCm === null) {
      await ctx.reply(PROFILE_INVALID_HEIGHT_MESSAGE);
      return;
    }

    updateOnboardingSession(telegramUserId, {
      step: "timezoneRegion",
      flow: session.flow,
      draft: {
        ...session.draft,
        heightCm,
      },
    });
    await askStepQuestion(ctx, "timezoneRegion");
    return;
  }

  await ctx.reply(TIMEZONE_REGION_QUESTION);
};

export const handleProfileCallback = async (ctx: BotContext): Promise<void> => {
  const data = ctx.callbackQuery?.data;
  const telegramUserId = ctx.callbackQuery?.from.id;

  if (!data || !telegramUserId) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const action = parseProfileCallbackAction(data);

  if (!action) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const telegramUserIdText = String(telegramUserId);

  try {
    const state = getConversationState(telegramUserIdText);

    if (action.kind === "skip") {
      if (state.flow !== "idle") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      clearSessionMode(telegramUserIdText);
      await ctx.editMessageText(PROFILE_ONBOARDING_SKIPPED_MESSAGE);
      await ctx.reply(MAIN_MENU_MESSAGE, {
        reply_markup: buildMainMenuKeyboard(),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "nutritionSkip") {
      if (state.flow !== "idle") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      clearSessionMode(telegramUserIdText);
      await ctx.editMessageReplyMarkup();
      await ctx.reply(MAIN_MENU_MESSAGE, {
        reply_markup: buildMainMenuKeyboard(),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "start") {
      if (state.flow !== "idle") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      startOnboardingSession(telegramUserIdText);
      await editToStepQuestion(ctx, "age");
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "nutritionStart") {
      if (state.flow !== "idle") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      const user = await getOrCreateUser(telegramUserIdText);
      const profile = await getUserProfile(user.id);

      if (!hasRequiredNutritionProfileFields(profile)) {
        clearSessionMode(telegramUserIdText);
        await ctx.editMessageText(NUTRITION_PLAN_PROFILE_REQUIRED_MESSAGE, {
          reply_markup: buildNutritionPlanProfileRequiredKeyboard(),
        });
        await ctx.answerCallbackQuery();
        return;
      }

      startNutritionPlanSession(telegramUserIdText);
      await ctx.editMessageReplyMarkup();
      await ctx.reply(NUTRITION_ACTIVITY_QUESTION, {
        reply_markup: buildNutritionActivityKeyboard(),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "nutritionActivity") {
      if (state.flow !== "nutrition_plan" || state.step !== "activityLevel") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      const session = getNutritionPlanSession(telegramUserIdText);

      if (!session) {
        await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
        return;
      }

      updateNutritionPlanSession(telegramUserIdText, {
        step: "goal",
        draft: {
          ...session.draft,
          activityLevel: action.activityLevel,
        },
      });
      await ctx.editMessageText(
        formatCompletedStepMessage(
          NUTRITION_ACTIVITY_QUESTION,
          formatActivityLevelLabel(action.activityLevel),
        ),
      );
      await ctx.reply(NUTRITION_GOAL_QUESTION, {
        reply_markup: buildNutritionGoalKeyboard(),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "nutritionGoal") {
      if (state.flow !== "nutrition_plan" || state.step !== "goal") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      await ctx.editMessageText(
        formatCompletedStepMessage(
          NUTRITION_GOAL_QUESTION,
          formatNutritionGoalLabel(action.goal),
        ),
      );
      await completeNutritionPlanFlow(ctx, telegramUserIdText, action.goal);
      await ctx.answerCallbackQuery();
      return;
    }

    const session = getOnboardingSession(telegramUserIdText);

    if (!session) {
      await handleStaleCallback(ctx, telegramUserIdText);
      return;
    }

    if (action.kind === "timezoneRegion") {
      if (state.flow !== "onboarding" || state.step !== "timezoneRegion") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      updateOnboardingSession(telegramUserIdText, {
        ...session,
        step: "timezone",
      });

      await ctx.editMessageReplyMarkup();
      await ctx.reply(TIMEZONE_CITY_QUESTION, {
        reply_markup: buildTimezoneKeyboard(action.region),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "timezoneBack") {
      if (state.flow !== "onboarding" || state.step !== "timezone") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      updateOnboardingSession(telegramUserIdText, {
        ...session,
        step: "timezoneRegion",
      });

      await ctx.editMessageText(TIMEZONE_REGION_QUESTION, {
        reply_markup: buildTimezoneRegionKeyboard(),
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (action.kind === "timezone") {
      if (state.flow !== "onboarding" || state.step !== "timezone") {
        await handleStaleCallback(ctx, telegramUserIdText);
        return;
      }

      if (session.flow === "timezone") {
        const user = await getOrCreateUser(telegramUserIdText);
        await updateUserTimezone(user.id, action.timezone);
        const pendingAction = getPendingAction(telegramUserIdText);
        clearPendingAction(telegramUserIdText);

        if (pendingAction) {
          await ctx.editMessageText(
            formatCompletedStepMessage(
              TIMEZONE_CITY_QUESTION,
              formatTimezoneLabel(action.timezone),
            ),
          );
          await ctx.answerCallbackQuery();
          await processPendingFoodAction(
            ctx,
            telegramUserIdText,
            telegramUserId,
            pendingAction,
          );
          return;
        } else {
          clearSessionMode(telegramUserIdText);
          await ctx.editMessageText(
            formatCompletedStepMessage(
              TIMEZONE_CITY_QUESTION,
              formatTimezoneLabel(action.timezone),
            ),
          );
          await ctx.reply(TIMEZONE_SET_MESSAGE);
          await ctx.reply(MAIN_MENU_MESSAGE, {
            reply_markup: buildMainMenuKeyboard(),
          });
        }
        await ctx.answerCallbackQuery();
        return;
      }

      await ctx.editMessageText(
        formatCompletedStepMessage(
          TIMEZONE_CITY_QUESTION,
          formatTimezoneLabel(action.timezone),
        ),
      );
      await completeProfileFlow(ctx, telegramUserIdText, {
        ...session.draft,
        timezone: action.timezone,
      });
      await ctx.answerCallbackQuery();
      return;
    }

    if (session.step !== "sex" || action.kind !== "sex") {
      await handleStaleCallback(ctx, telegramUserIdText);
      return;
    }

    if (state.flow !== "onboarding" || state.step !== "sex") {
      await handleStaleCallback(ctx, telegramUserIdText);
      return;
    }

    const nextStep = getNextStep(session.step);

    if (!nextStep) {
      await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
      return;
    }

    updateOnboardingSession(telegramUserIdText, {
      step: nextStep,
      flow: session.flow,
      draft: {
        ...session.draft,
        sex: action.sex,
      },
    });

    await ctx.editMessageText(
      formatCompletedStepMessage(PROFILE_SEX_QUESTION, formatSexLabel(action.sex)),
    );
    await askStepQuestion(ctx, nextStep);
    await ctx.answerCallbackQuery();
  } catch (error: unknown) {
    logger.error("Profile onboarding callback failed", {
      event: "profile.onboarding_callback.failed",
      error,
      action,
      telegramUserId,
    });

    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
  }
};

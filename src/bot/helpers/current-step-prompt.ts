import type { BotContext } from "@/bot/create-bot.js";
import {
  buildDraftMealFinalKeyboard,
  buildDraftMealReviewKeyboard,
} from "@/bot/helpers/draft-meal-keyboard.js";
import {
  buildMealMetadataKeyboard,
  getMealMetadataPromptMessage,
} from "@/bot/helpers/meal-metadata-keyboard.js";
import {
  buildMainMenuKeyboard,
  buildNutritionActivityKeyboard,
  buildNutritionGoalKeyboard,
  buildProfileSexKeyboard,
  buildTimezoneRegionKeyboard,
} from "@/bot/helpers/menu-keyboard.js";
import {
  getConversationState,
  type ConversationState,
} from "@/bot/helpers/session-state.js";
import {
  ADD_ENTRY_MESSAGE,
  BUTTON_INPUT_REQUIRED_MESSAGE,
  CORRECTION_PROMPT_MESSAGE,
  MAIN_MENU_MESSAGE,
  NUTRITION_ACTIVITY_QUESTION,
  NUTRITION_GOAL_QUESTION,
  PROFILE_AGE_QUESTION,
  PROFILE_HEIGHT_QUESTION,
  PROFILE_SEX_QUESTION,
  PROFILE_WEIGHT_QUESTION,
  TIMEZONE_REGION_QUESTION,
} from "@/bot/messages.js";
import { formatFoodParseResult } from "@/modules/ai/food-response.formatter.js";
import { getMealById } from "@/modules/meals/meal.service.js";

const replyWithOnboardingStep = async (
  ctx: BotContext,
  state: Extract<ConversationState, { flow: "onboarding" }>,
): Promise<void> => {
  if (state.step === "age") {
    await ctx.reply(PROFILE_AGE_QUESTION);
    return;
  }

  if (state.step === "sex") {
    await ctx.reply(PROFILE_SEX_QUESTION, {
      reply_markup: buildProfileSexKeyboard(),
    });
    return;
  }

  if (state.step === "weightKg") {
    await ctx.reply(PROFILE_WEIGHT_QUESTION);
    return;
  }

  if (state.step === "heightCm") {
    await ctx.reply(PROFILE_HEIGHT_QUESTION);
    return;
  }

  await ctx.reply(TIMEZONE_REGION_QUESTION, {
    reply_markup: buildTimezoneRegionKeyboard(),
  });
};

const replyWithNutritionPlanStep = async (
  ctx: BotContext,
  state: Extract<ConversationState, { flow: "nutrition_plan" }>,
): Promise<void> => {
  if (state.step === "activityLevel") {
    await ctx.reply(NUTRITION_ACTIVITY_QUESTION, {
      reply_markup: buildNutritionActivityKeyboard(),
    });
    return;
  }

  await ctx.reply(NUTRITION_GOAL_QUESTION, {
    reply_markup: buildNutritionGoalKeyboard(),
  });
};

const replyWithFoodInputStep = async (
  ctx: BotContext,
  state: Extract<ConversationState, { flow: "food_input" }>,
): Promise<void> => {
  if (state.step === "awaiting_food") {
    await ctx.reply(ADD_ENTRY_MESSAGE);
    return;
  }

  if (state.step === "review_draft" && state.data.draftMeal) {
    await ctx.reply(formatFoodParseResult(state.data.draftMeal.data.parsed), {
      reply_markup: state.data.draftMeal.data.correctionUsed
        ? buildDraftMealFinalKeyboard(state.data.draftMeal.id)
        : buildDraftMealReviewKeyboard(state.data.draftMeal.id),
    });
    return;
  }

  if (state.data.savedMealId) {
    const meal = await getMealById(state.data.savedMealId);

    if (meal) {
      const keyboard = buildMealMetadataKeyboard(meal);

      if (!keyboard) {
        await ctx.reply(BUTTON_INPUT_REQUIRED_MESSAGE);
        return;
      }

      await ctx.reply(getMealMetadataPromptMessage(meal), {
        reply_markup: keyboard,
      });
      return;
    }
  }

  await ctx.reply(BUTTON_INPUT_REQUIRED_MESSAGE);
};

export const replyWithCurrentStepPrompt = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  const state = getConversationState(telegramUserId);

  if (state.flow === "idle") {
    await ctx.reply(MAIN_MENU_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  if (state.flow === "onboarding") {
    await replyWithOnboardingStep(ctx, state);
    return;
  }

  if (state.flow === "nutrition_plan") {
    await replyWithNutritionPlanStep(ctx, state);
    return;
  }

  if (state.flow === "food_input") {
    await replyWithFoodInputStep(ctx, state);
    return;
  }

  await ctx.reply(CORRECTION_PROMPT_MESSAGE);
};

import type { BotContext } from "@/bot/create-bot.js";
import {
  handleProfileTextInput,
  promptTimezoneSelection,
} from "@/bot/handlers/profile-onboarding-handler.js";
import {
  buildDraftMealFinalKeyboard,
  buildDraftMealReviewKeyboard,
} from "@/bot/helpers/draft-meal-keyboard.js";
import {
  buildMainMenuKeyboard,
  buildNutritionActivityKeyboard,
  buildNutritionGoalKeyboard,
} from "@/bot/helpers/menu-keyboard.js";
import {
  processFoodCorrectionInput,
  processFoodTextInput,
} from "@/bot/helpers/process-food-input.js";
import {
  clearSessionMode,
  getConversationState,
  setPendingAction,
} from "@/bot/helpers/session-state.js";
import {
  BUTTON_INPUT_REQUIRED_MESSAGE,
  CORRECTION_USAGE_LIMIT_REACHED_MESSAGE,
  IDLE_INPUT_MESSAGE,
  DRAFT_MEAL_EXPIRED_MESSAGE,
  INVALID_CORRECTION_MESSAGE,
  INVALID_FOOD_INPUT_MESSAGE,
  NUTRITION_ACTIVITY_QUESTION,
  NUTRITION_GOAL_QUESTION,
  TIMEZONE_REQUIRED_MESSAGE,
  USER_PROCESSING_FALLBACK_MESSAGE,
} from "@/bot/messages.js";
import { isValidFoodText } from "@/bot/helpers/food-input-guard.js";
import { logger } from "@/lib/logger.js";
import { usageService } from "@/modules/usage/usage.service.js";
import { getUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

export const handleText = async (ctx: BotContext): Promise<void> => {
  const message = ctx.message;
  const text = message?.text;

  if (!text) {
    return;
  }

  const telegramUserId = message.from?.id;

  if (!telegramUserId) {
    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  const telegramUserIdText = String(telegramUserId);
  const state = getConversationState(telegramUserIdText);

  if (state.flow === "onboarding") {
    await handleProfileTextInput(ctx, telegramUserIdText, text);
    return;
  }

  const trimmedText = text.trim();

  if (state.flow === "nutrition_plan") {
    await ctx.reply(
      state.step === "activityLevel"
        ? NUTRITION_ACTIVITY_QUESTION
        : NUTRITION_GOAL_QUESTION,
      {
        reply_markup:
          state.step === "activityLevel"
            ? buildNutritionActivityKeyboard()
            : buildNutritionGoalKeyboard(),
      },
    );
    return;
  }

  if (state.flow === "correction") {
    if (!isValidFoodText(trimmedText)) {
      await ctx.reply(INVALID_CORRECTION_MESSAGE);
      return;
    }

    try {
      const user = await getOrCreateUser(telegramUserIdText);
      const profile = await getUserProfile(user.id);

      if (!(await usageService.checkUsageAvailable(user, profile))) {
        clearSessionMode(telegramUserIdText);
        await ctx.reply(CORRECTION_USAGE_LIMIT_REACHED_MESSAGE, {
          reply_markup: buildDraftMealFinalKeyboard(state.data.draftMeal.id),
        });
        return;
      }
    } catch (error: unknown) {
      logger.error("Correction usage guard failed", {
        event: "correction.usage_guard.failed",
        error,
        telegramUserId,
      });

      await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
      return;
    }

    const correctionResult = await processFoodCorrectionInput(
      ctx,
      telegramUserIdText,
      telegramUserId,
      trimmedText,
    );

    if (correctionResult === "expired") {
      await ctx.reply(DRAFT_MEAL_EXPIRED_MESSAGE, {
        reply_markup: buildMainMenuKeyboard(),
      });
      return;
    }

    if (correctionResult === "missing") {
      await ctx.reply(IDLE_INPUT_MESSAGE, {
        reply_markup: buildMainMenuKeyboard(),
      });
    }

    return;
  }

  if (state.flow === "food_input" && state.step !== "awaiting_food") {
    if (state.step === "review_draft" && state.data.draftMeal) {
      await ctx.reply(BUTTON_INPUT_REQUIRED_MESSAGE, {
        reply_markup: state.data.draftMeal.data.correctionUsed
          ? buildDraftMealFinalKeyboard(state.data.draftMeal.id)
          : buildDraftMealReviewKeyboard(state.data.draftMeal.id),
      });
      return;
    }

    await ctx.reply(BUTTON_INPUT_REQUIRED_MESSAGE);
    return;
  }

  if (state.flow !== "food_input" || state.step !== "awaiting_food") {
    await ctx.reply(IDLE_INPUT_MESSAGE, {
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  if (!isValidFoodText(trimmedText)) {
    await ctx.reply(INVALID_FOOD_INPUT_MESSAGE);
    return;
  }

  try {
    const user = await getOrCreateUser(telegramUserIdText);
    const profile = await getUserProfile(user.id);

    if (!profile?.timezone) {
      setPendingAction(telegramUserIdText, {
        type: "food_input",
        payload: {
          kind: "text",
          text: trimmedText,
        },
      });
      await ctx.reply(TIMEZONE_REQUIRED_MESSAGE);
      await promptTimezoneSelection(ctx, telegramUserIdText);
      return;
    }
  } catch (error: unknown) {
    logger.error("Timezone guard failed", {
      event: "timezone.guard.failed",
      error,
      telegramUserId,
      source: "text",
    });

    await ctx.reply(USER_PROCESSING_FALLBACK_MESSAGE);
    return;
  }

  await processFoodTextInput(ctx, telegramUserIdText, telegramUserId, trimmedText);
};

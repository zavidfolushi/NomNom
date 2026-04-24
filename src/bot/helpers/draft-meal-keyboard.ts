import { InlineKeyboard } from "grammy";

export const DRAFT_MEAL_CALLBACK_PREFIX = "draft_meal";

export const DRAFT_MEAL_CORRECT_ACTION = "correct";
export const DRAFT_MEAL_CONFIRM_ACTION = "confirm";
export const DRAFT_MEAL_DELETE_ACTION = "delete";

export type DraftMealAction =
  | typeof DRAFT_MEAL_CORRECT_ACTION
  | typeof DRAFT_MEAL_CONFIRM_ACTION
  | typeof DRAFT_MEAL_DELETE_ACTION;

const buildDraftMealCallbackData = (
  action: DraftMealAction,
  draftId: string,
): string => {
  return `${DRAFT_MEAL_CALLBACK_PREFIX}:${action}:${draftId}`;
};

export const buildDraftMealReviewKeyboard = (draftId: string): InlineKeyboard => {
  return new InlineKeyboard()
    .text(
      "✏️ Внести корекцію",
      buildDraftMealCallbackData(DRAFT_MEAL_CORRECT_ACTION, draftId),
    )
    .row()
    .text(
      "✅ Підтвердити",
      buildDraftMealCallbackData(DRAFT_MEAL_CONFIRM_ACTION, draftId),
    )
    .text(
      "🗑 Видалити",
      buildDraftMealCallbackData(DRAFT_MEAL_DELETE_ACTION, draftId),
    );
};

export const buildDraftMealFinalKeyboard = (draftId: string): InlineKeyboard => {
  return new InlineKeyboard()
    .text(
      "✅ Підтвердити",
      buildDraftMealCallbackData(DRAFT_MEAL_CONFIRM_ACTION, draftId),
    )
    .text(
      "🗑 Видалити",
      buildDraftMealCallbackData(DRAFT_MEAL_DELETE_ACTION, draftId),
    );
};

import { InlineKeyboard } from "grammy";

export const DRAFT_MEAL_CALLBACK_PREFIX = "draft_meal";

export const DRAFT_MEAL_CORRECT_ACTION = "correct";
export const DRAFT_MEAL_CONFIRM_ACTION = "confirm";
export const DRAFT_MEAL_DELETE_ACTION = "delete";

export type DraftMealAction =
  | typeof DRAFT_MEAL_CORRECT_ACTION
  | typeof DRAFT_MEAL_CONFIRM_ACTION
  | typeof DRAFT_MEAL_DELETE_ACTION;

const buildDraftMealCallbackData = (action: DraftMealAction): string => {
  return `${DRAFT_MEAL_CALLBACK_PREFIX}:${action}`;
};

export const buildDraftMealReviewKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard()
    .text("✏️ Внести корекцію", buildDraftMealCallbackData(DRAFT_MEAL_CORRECT_ACTION))
    .row()
    .text("✅ Підтвердити", buildDraftMealCallbackData(DRAFT_MEAL_CONFIRM_ACTION))
    .text("🗑 Видалити", buildDraftMealCallbackData(DRAFT_MEAL_DELETE_ACTION));
};

export const buildDraftMealFinalKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard()
    .text("✅ Підтвердити", buildDraftMealCallbackData(DRAFT_MEAL_CONFIRM_ACTION))
    .text("🗑 Видалити", buildDraftMealCallbackData(DRAFT_MEAL_DELETE_ACTION));
};

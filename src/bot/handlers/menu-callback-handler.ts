import type { BotContext } from "@/bot/create-bot.js";
import {
  buildBackToMainMenuKeyboard,
  buildMainMenuKeyboard,
  buildProfileScreenKeyboard,
  buildSettingsConfirmationKeyboard,
  buildSettingsKeyboard,
  buildStartAgainKeyboard,
  buildStatsMenuKeyboard,
  MENU_CALLBACK_PREFIX,
  SETTINGS_CALLBACK_PREFIX,
  STATS_CALLBACK_PREFIX,
  type MainMenuAction,
  type SettingsAction,
  type StatsAction,
} from "@/bot/helpers/menu-keyboard.js";
import {
  sendAddEntryHelperMessage,
  storeCurrentMessageAsHelper,
} from "@/bot/helpers/ready-message.js";
import {
  clearSessionMode,
  setSessionMode,
} from "@/bot/helpers/session-state.js";
import {
  ADD_ENTRY_MESSAGE,
  FINISH_SESSION_MESSAGE,
  MAIN_MENU_MESSAGE,
  MEAL_METADATA_UNAVAILABLE_MESSAGE,
  SETTINGS_CLEAR_TODAY_CONFIRMATION_MESSAGE,
  SETTINGS_CLEAR_TODAY_SUCCESS_MESSAGE,
  SETTINGS_CLEAR_YESTERDAY_CONFIRMATION_MESSAGE,
  SETTINGS_CLEAR_YESTERDAY_SUCCESS_MESSAGE,
  SETTINGS_DELETE_FALLBACK_MESSAGE,
  SETTINGS_DELETE_LAST_SUCCESS_MESSAGE,
  SETTINGS_MESSAGE,
  SETTINGS_NO_MEALS_MESSAGE,
  STATS_MENU_MESSAGE,
} from "@/bot/messages.js";
import { logger } from "@/lib/logger.js";
import {
  deleteLatestMeal,
  deleteTodayMeals,
  deleteYesterdayMeals,
  getMealDeleteAvailability,
} from "@/modules/meals/meal.service.js";
import {
  formatDayReport,
  formatSevenDayAverageReport,
} from "@/modules/reports/report.formatter.js";
import {
  getSevenDayAverageReport,
  getTodayReport,
  getYesterdayReport,
} from "@/modules/reports/report.service.js";
import {
  formatUserProfile,
  isProfileEmpty,
} from "@/modules/users/profile.formatter.js";
import { getUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

type MenuCallbackAction =
  | {
      kind: "main";
      action: MainMenuAction;
    }
  | {
      kind: "stats";
      action: StatsAction;
    }
  | {
      kind: "settings";
      action: SettingsAction;
    };

const parseMainMenuAction = (value: string): MainMenuAction | null => {
  switch (value) {
    case "ADD_ENTRY":
    case "STATS":
    case "SETTINGS":
    case "PROFILE":
    case "FINISH":
    case "START_AGAIN":
      return value;
    default:
      return null;
  }
};

const parseStatsAction = (value: string): StatsAction | null => {
  switch (value) {
    case "TODAY":
    case "YESTERDAY":
    case "SEVEN_DAYS":
    case "BACK":
      return value;
    default:
      return null;
  }
};

const parseSettingsAction = (value: string): SettingsAction | null => {
  switch (value) {
    case "DELETE_LAST":
    case "CLEAR_TODAY":
    case "CLEAR_TODAY_CONFIRM":
    case "CLEAR_YESTERDAY":
    case "CLEAR_YESTERDAY_CONFIRM":
    case "CANCEL":
      return value;
    default:
      return null;
  }
};

const parseMenuCallbackAction = (data: string): MenuCallbackAction | null => {
  const [prefix, value] = data.split(":");

  if (!prefix || !value) {
    return null;
  }

  if (prefix === MENU_CALLBACK_PREFIX) {
    const action = parseMainMenuAction(value);

    return action ? { kind: "main", action } : null;
  }

  if (prefix === STATS_CALLBACK_PREFIX) {
    const action = parseStatsAction(value);

    return action ? { kind: "stats", action } : null;
  }

  if (prefix === SETTINGS_CALLBACK_PREFIX) {
    const action = parseSettingsAction(value);

    return action ? { kind: "settings", action } : null;
  }

  return null;
};

const editMainMenu = async (ctx: BotContext, text = MAIN_MENU_MESSAGE): Promise<void> => {
  await ctx.editMessageText(text, {
    reply_markup: buildMainMenuKeyboard(),
  });
};

const editStatsMenu = async (ctx: BotContext): Promise<void> => {
  await ctx.editMessageText(STATS_MENU_MESSAGE, {
    reply_markup: buildStatsMenuKeyboard(),
  });
};

const editSettingsMenu = async (ctx: BotContext, userId: string): Promise<void> => {
  const availability = await getMealDeleteAvailability(userId);
  const message = availability.hasMeals ? SETTINGS_MESSAGE : SETTINGS_NO_MEALS_MESSAGE;

  await ctx.editMessageText(message, {
    reply_markup: buildSettingsKeyboard(availability),
  });
};

const handleAddEntry = async (
  ctx: BotContext,
  telegramUserId: string,
): Promise<void> => {
  setSessionMode(telegramUserId, "awaiting_food");

  try {
    await ctx.editMessageText(ADD_ENTRY_MESSAGE);
    storeCurrentMessageAsHelper(ctx, telegramUserId);
  } catch {
    await sendAddEntryHelperMessage(ctx, telegramUserId);
  }
};

const handleMainMenuAction = async (
  ctx: BotContext,
  telegramUserId: string,
  action: MainMenuAction,
): Promise<void> => {
  if (action === "ADD_ENTRY") {
    await handleAddEntry(ctx, telegramUserId);
    return;
  }

  clearSessionMode(telegramUserId);

  if (action === "STATS") {
    await editStatsMenu(ctx);
    return;
  }

  if (action === "SETTINGS") {
    const user = await getOrCreateUser(telegramUserId);
    await editSettingsMenu(ctx, user.id);
    return;
  }

  if (action === "PROFILE") {
    const user = await getOrCreateUser(telegramUserId);
    const profile = await getUserProfile(user.id);

    await ctx.editMessageText(formatUserProfile(profile), {
      reply_markup: buildProfileScreenKeyboard(isProfileEmpty(profile)),
    });
    return;
  }

  if (action === "FINISH") {
    await ctx.editMessageText(FINISH_SESSION_MESSAGE, {
      reply_markup: buildStartAgainKeyboard(),
    });
    return;
  }

  await editMainMenu(ctx);
};

const handleSettingsAction = async (
  ctx: BotContext,
  userId: string,
  action: SettingsAction,
): Promise<void> => {
  if (action === "CANCEL") {
    await editSettingsMenu(ctx, userId);
    return;
  }

  if (action === "DELETE_LAST") {
    const isDeleted = await deleteLatestMeal(userId);

    await ctx.editMessageText(
      isDeleted ? SETTINGS_DELETE_LAST_SUCCESS_MESSAGE : SETTINGS_DELETE_FALLBACK_MESSAGE,
      {
        reply_markup: buildBackToMainMenuKeyboard(),
      },
    );
    return;
  }

  if (action === "CLEAR_TODAY") {
    await ctx.editMessageText(SETTINGS_CLEAR_TODAY_CONFIRMATION_MESSAGE, {
      reply_markup: buildSettingsConfirmationKeyboard("CLEAR_TODAY_CONFIRM"),
    });
    return;
  }

  if (action === "CLEAR_YESTERDAY") {
    await ctx.editMessageText(SETTINGS_CLEAR_YESTERDAY_CONFIRMATION_MESSAGE, {
      reply_markup: buildSettingsConfirmationKeyboard("CLEAR_YESTERDAY_CONFIRM"),
    });
    return;
  }

  const deletedCount =
    action === "CLEAR_TODAY_CONFIRM"
      ? await deleteTodayMeals(userId)
      : await deleteYesterdayMeals(userId);
  const successMessage =
    action === "CLEAR_TODAY_CONFIRM"
      ? SETTINGS_CLEAR_TODAY_SUCCESS_MESSAGE
      : SETTINGS_CLEAR_YESTERDAY_SUCCESS_MESSAGE;

  await ctx.editMessageText(
    deletedCount > 0 ? successMessage : SETTINGS_DELETE_FALLBACK_MESSAGE,
    {
      reply_markup: buildBackToMainMenuKeyboard(),
    },
  );
};

const handleStatsAction = async (
  ctx: BotContext,
  userId: string,
  action: StatsAction,
): Promise<void> => {
  if (action === "BACK") {
    await editMainMenu(ctx);
    return;
  }

  if (action === "TODAY") {
    await ctx.editMessageText(formatDayReport(await getTodayReport(userId)), {
      reply_markup: buildStatsMenuKeyboard(),
    });
    return;
  }

  if (action === "YESTERDAY") {
    await ctx.editMessageText(formatDayReport(await getYesterdayReport(userId)), {
      reply_markup: buildStatsMenuKeyboard(),
    });
    return;
  }

  await ctx.editMessageText(
    formatSevenDayAverageReport(await getSevenDayAverageReport(userId)),
    {
      reply_markup: buildStatsMenuKeyboard(),
    },
  );
};

export const handleMenuCallback = async (ctx: BotContext): Promise<void> => {
  const data = ctx.callbackQuery?.data;
  const telegramUserId = ctx.callbackQuery?.from.id;

  if (!data || !telegramUserId) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  const action = parseMenuCallbackAction(data);

  if (!action) {
    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
    return;
  }

  try {
    const telegramUserIdText = String(telegramUserId);

    if (action.kind === "main") {
      await handleMainMenuAction(ctx, telegramUserIdText, action.action);
    } else if (action.kind === "stats") {
      const user = await getOrCreateUser(telegramUserIdText);
      await handleStatsAction(ctx, user.id, action.action);
    } else {
      const user = await getOrCreateUser(telegramUserIdText);
      await handleSettingsAction(ctx, user.id, action.action);
    }

    await ctx.answerCallbackQuery();
  } catch (error: unknown) {
    logger.error("Menu callback failed", {
      event: "menu.callback.failed",
      error,
      action,
      telegramUserId,
    });

    await ctx.answerCallbackQuery(MEAL_METADATA_UNAVAILABLE_MESSAGE);
  }
};

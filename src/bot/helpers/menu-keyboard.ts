import { InlineKeyboard } from "grammy";

export const MENU_CALLBACK_PREFIX = "menu";
export const STATS_CALLBACK_PREFIX = "stats";
export const PROFILE_CALLBACK_PREFIX = "profile";
export const SETTINGS_CALLBACK_PREFIX = "settings";

export type MainMenuAction =
  | "ADD_ENTRY"
  | "STATS"
  | "SETTINGS"
  | "PROFILE"
  | "FINISH"
  | "START_AGAIN";

export type StatsAction = "TODAY" | "YESTERDAY" | "SEVEN_DAYS" | "BACK";

export type ProfileAction = "START" | "SKIP" | "SEX_MALE" | "SEX_FEMALE";

export type SettingsAction =
  | "DELETE_LAST"
  | "CLEAR_TODAY"
  | "CLEAR_TODAY_CONFIRM"
  | "CLEAR_YESTERDAY"
  | "CLEAR_YESTERDAY_CONFIRM"
  | "CANCEL";

export type SettingsKeyboardState = {
  hasMeals: boolean;
  hasTodayMeals: boolean;
  hasYesterdayMeals: boolean;
};

const buildMenuCallbackData = (action: MainMenuAction): string => {
  return `${MENU_CALLBACK_PREFIX}:${action}`;
};

const buildStatsCallbackData = (action: StatsAction): string => {
  return `${STATS_CALLBACK_PREFIX}:${action}`;
};

export const buildProfileCallbackData = (action: ProfileAction): string => {
  return `${PROFILE_CALLBACK_PREFIX}:${action}`;
};

const buildSettingsCallbackData = (action: SettingsAction): string => {
  return `${SETTINGS_CALLBACK_PREFIX}:${action}`;
};

export const buildMainMenuKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard()
    .text("➕ Додати запис", buildMenuCallbackData("ADD_ENTRY"))
    .row()
    .text("📊 Статистика", buildMenuCallbackData("STATS"))
    .row()
    .text("⚙️ Налаштування", buildMenuCallbackData("SETTINGS"))
    .text("👤 Профіль", buildMenuCallbackData("PROFILE"))
    .row()
    .text("✅ Завершити", buildMenuCallbackData("FINISH"));
};

export const buildStatsMenuKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard()
    .text("📅 Сьогодні", buildStatsCallbackData("TODAY"))
    .text("🌙 Вчора", buildStatsCallbackData("YESTERDAY"))
    .row()
    .text("📊 7 днів", buildStatsCallbackData("SEVEN_DAYS"))
    .row()
    .text("⬅️ Назад", buildStatsCallbackData("BACK"));
};

export const buildStartAgainKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard().text("▶️ Почати знову", buildMenuCallbackData("START_AGAIN"));
};

export const buildBackToMainMenuKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard().text("⬅️ Назад", buildMenuCallbackData("START_AGAIN"));
};

export const buildProfileOnboardingIntroKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard()
    .text("Почати", buildProfileCallbackData("START"))
    .text("Пропустити", buildProfileCallbackData("SKIP"));
};

export const buildProfileSexKeyboard = (): InlineKeyboard => {
  return new InlineKeyboard()
    .text("Чоловіча", buildProfileCallbackData("SEX_MALE"))
    .text("Жіноча", buildProfileCallbackData("SEX_FEMALE"));
};

export const buildSettingsKeyboard = ({
  hasMeals,
  hasTodayMeals,
  hasYesterdayMeals,
}: SettingsKeyboardState): InlineKeyboard => {
  const keyboard = new InlineKeyboard();

  if (hasMeals) {
    keyboard.text("🗑 Видалити останній запис", buildSettingsCallbackData("DELETE_LAST")).row();
  }

  if (hasTodayMeals) {
    keyboard.text("🧹 Очистити сьогодні", buildSettingsCallbackData("CLEAR_TODAY")).row();
  }

  if (hasYesterdayMeals) {
    keyboard.text("🧹 Очистити вчора", buildSettingsCallbackData("CLEAR_YESTERDAY")).row();
  }

  return keyboard.text("⬅️ Назад", buildMenuCallbackData("START_AGAIN"));
};

export const buildSettingsConfirmationKeyboard = (
  action: Extract<SettingsAction, "CLEAR_TODAY_CONFIRM" | "CLEAR_YESTERDAY_CONFIRM">,
): InlineKeyboard => {
  return new InlineKeyboard()
    .text("Так", buildSettingsCallbackData(action))
    .text("Скасувати", buildSettingsCallbackData("CANCEL"));
};

export const buildProfileScreenKeyboard = (isEmpty: boolean): InlineKeyboard => {
  const editLabel = isEmpty ? "✏️ Заповнити профіль" : "✏️ Редагувати профіль";

  return new InlineKeyboard()
    .text(editLabel, buildProfileCallbackData("START"))
    .row()
    .text("⬅️ Назад", buildMenuCallbackData("START_AGAIN"));
};

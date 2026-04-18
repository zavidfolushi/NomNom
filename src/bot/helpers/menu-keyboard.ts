import { InlineKeyboard } from "grammy";

export const MENU_CALLBACK_PREFIX = "menu";
export const STATS_CALLBACK_PREFIX = "stats";
export const PROFILE_CALLBACK_PREFIX = "profile";

export type MainMenuAction =
  | "ADD_ENTRY"
  | "STATS"
  | "SETTINGS"
  | "PROFILE"
  | "FINISH"
  | "START_AGAIN";

export type StatsAction = "TODAY" | "YESTERDAY" | "SEVEN_DAYS" | "BACK";

export type ProfileAction = "START" | "SKIP" | "SEX_MALE" | "SEX_FEMALE";

const buildMenuCallbackData = (action: MainMenuAction): string => {
  return `${MENU_CALLBACK_PREFIX}:${action}`;
};

const buildStatsCallbackData = (action: StatsAction): string => {
  return `${STATS_CALLBACK_PREFIX}:${action}`;
};

export const buildProfileCallbackData = (action: ProfileAction): string => {
  return `${PROFILE_CALLBACK_PREFIX}:${action}`;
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

export const buildSettingsKeyboard = (): InlineKeyboard => {
  return buildBackToMainMenuKeyboard();
};

export const buildProfileScreenKeyboard = (isEmpty: boolean): InlineKeyboard => {
  const editLabel = isEmpty ? "✏️ Заповнити профіль" : "✏️ Редагувати профіль";

  return new InlineKeyboard()
    .text(editLabel, buildProfileCallbackData("START"))
    .row()
    .text("⬅️ Назад", buildMenuCallbackData("START_AGAIN"));
};

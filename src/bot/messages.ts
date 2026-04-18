export const START_MESSAGE = [
  "Привіт 👋",
  "",
  "Що хочеш зробити?",
].join("\n");

export const ADD_ENTRY_MESSAGE = [
  "📸 Надішли фото або опиши що ти їв",
  "Я порахую калорії і додам у щоденник",
].join("\n");

export const MAIN_MENU_MESSAGE = "Що хочеш зробити?";

export const STATS_MENU_MESSAGE = "📊 Статистика";

export const SETTINGS_MESSAGE = "⚙️ Налаштування";

export const SETTINGS_MEAL_MANAGEMENT_MESSAGE = "🗑 Керування записами";

export const SETTINGS_NO_MEALS_MESSAGE = "Немає записів для видалення 🙏";

export const SETTINGS_TIMEZONE_MESSAGE = "🌍 Поточний часовий пояс";

export const TIMEZONE_REQUIRED_MESSAGE = [
  "Спочатку вкажи часовий пояс 🌍",
  "Це потрібно для правильного підрахунку статистики.",
].join("\n");

export const TIMEZONE_REGION_QUESTION = "🌍 Де ти зараз?";

export const TIMEZONE_UPDATED_MESSAGE = "Часовий пояс оновлено ✅";

export const TIMEZONE_SET_MESSAGE = "Часовий пояс встановлено ✅";

export const TIMEZONE_SET_ANALYZING_MESSAGE = [
  TIMEZONE_SET_MESSAGE,
  "⏳ Аналізую...",
].join("\n");

export const SETTINGS_DELETE_LAST_SUCCESS_MESSAGE = "Останній запис видалено ✅";

export const SETTINGS_CLEAR_TODAY_CONFIRMATION_MESSAGE =
  "Ти впевнений, що хочеш видалити всі записи за сьогодні?";

export const SETTINGS_CLEAR_YESTERDAY_CONFIRMATION_MESSAGE =
  "Ти впевнений, що хочеш видалити всі записи за вчора?";

export const SETTINGS_CLEAR_TODAY_SUCCESS_MESSAGE =
  "Всі записи за сьогодні видалено ✅";

export const SETTINGS_CLEAR_YESTERDAY_SUCCESS_MESSAGE =
  "Всі записи за вчора видалено ✅";

export const SETTINGS_DELETE_FALLBACK_MESSAGE = "Не вдалося виконати дію 🙏";

export const PROFILE_MESSAGE = "Профіль скоро буде доступний";

export const PROFILE_ONBOARDING_INTRO_MESSAGE = [
  "Привіт 👋",
  "",
  "Перед початком давай коротко налаштуємо профіль.",
  "Це допоможе точніше показувати статистику.",
].join("\n");

export const PROFILE_ONBOARDING_SKIPPED_MESSAGE =
  "Добре, це можна буде налаштувати пізніше в меню.";

export const PROFILE_AGE_QUESTION = "Скільки тобі років?";

export const PROFILE_SEX_QUESTION = "Обери стать";

export const PROFILE_WEIGHT_QUESTION = "Яка твоя вага зараз, кг?";

export const PROFILE_HEIGHT_QUESTION = "Який у тебе зріст, см?";

export const PROFILE_COMPLETED_MESSAGE = [
  "Готово ✅",
  "Профіль збережено.",
].join("\n");

export const NUTRITION_PLAN_INTRO_MESSAGE = [
  "Хочеш, я ще допоможу розрахувати твій орієнтовний денний раціон? 🍽",
  "",
  "Це дасть змогу бачити:",
  "• скільки калорій тобі потрібно на день",
  "• скільки вже залишилось сьогодні",
  "• чи вкладаєшся ти в свою ціль",
].join("\n");

export const NUTRITION_PLAN_PROFILE_REQUIRED_MESSAGE = [
  "Спочатку заповни основні дані профілю 🙏",
  "",
  "Для розрахунку денної норми потрібні:",
  "• вік",
  "• стать",
  "• вага",
  "• зріст",
].join("\n");

export const NUTRITION_ACTIVITY_QUESTION = [
  "Обери рівень активності:",
  "",
  "1. Низька",
  "До 5 тис. кроків на день, майже без тренувань",
  "",
  "2. Помірна",
  "5–8 тис. кроків на день, 2–3 тренування на тиждень",
  "",
  "3. Середня",
  "8–12 тис. кроків на день, 3–5 тренувань на тиждень",
  "",
  "4. Висока",
  "12+ тис. кроків на день, 5+ тренувань на тиждень або фізична робота",
].join("\n");

export const NUTRITION_GOAL_QUESTION = "Яка твоя ціль?";

export const PROFILE_INVALID_AGE_MESSAGE = "Для віку введи число від 10 до 100.";

export const PROFILE_INVALID_SEX_MESSAGE = "Обери стать кнопкою.";

export const PROFILE_INVALID_WEIGHT_MESSAGE = "Для ваги введи число в кг.";

export const PROFILE_INVALID_HEIGHT_MESSAGE = "Для зросту введи число в см.";

export const FINISH_SESSION_MESSAGE = [
  "Готово.",
  "",
  "Коли захочеш продовжити:",
].join("\n");

export const INVALID_FOOD_INPUT_MESSAGE = [
  "Це не схоже на коректний опис їжі 🙏",
  "Надішли фото або опиши одну страву без / на початку.",
].join("\n");

export const TEXT_RECEIVED_MESSAGE = "Текст отримано.";

export const TEXT_ECHO_PREFIX = "Ти написав:";

export const PHOTO_RECEIVED_MESSAGE = "Фото отримано.";

export const PHOTO_FILE_ID_LABEL = "file_id:";

export const PHOTO_CAPTION_LABEL = "Опис:";

export const PHOTO_NO_CAPTION_TEXT = "Опис: немає";

export const PHOTO_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося обробити фото. Спробуй надіслати його ще раз.";

export const MULTI_PHOTO_UNSUPPORTED_MESSAGE = [
  "Я поки можу обробити лише 1 фото за раз 🙏",
  "",
  "Надішли:",
  "• 1 фото",
  "• або текстовий опис",
  "• або 1 фото з описом",
].join("\n");

export const ANALYSIS_LOADING_MESSAGE = "⏳ Аналізую...";

export const CORRECTION_PROMPT_MESSAGE = [
  "Опиши, що потрібно уточнити 🙏",
  "",
  "Наприклад:",
  "• не було масла",
  "• страва була запечена",
  "• порція була менша",
].join("\n");

export const INVALID_CORRECTION_MESSAGE =
  "Опиши, що саме потрібно уточнити 🙏";

export const CORRECTION_APPLIED_MESSAGE =
  "Оновлено з урахуванням уточнення ✏️";

export const DRAFT_MEAL_CANCELLED_MESSAGE = "Запис скасовано 🙏";

export const DRAFT_MEAL_EXPIRED_MESSAGE = [
  "Сесія застаріла 🙏",
  "Спробуй ще раз",
].join("\n");

export const IDLE_INPUT_MESSAGE = "Обери дію в меню, щоб почати.";

export const USER_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося визначити користувача. Спробуй надіслати повідомлення ще раз.";

export const AI_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося обробити запит 🙏\nСпробуй ще раз";

export const PHOTO_AI_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося обробити запит 🙏\nСпробуй ще раз";

export const MEAL_METADATA_SAVED_MESSAGE = "Збережено.";

export const MEAL_METADATA_UNAVAILABLE_MESSAGE = "Не вдалося оновити цей запис.";

export const buildTextReply = (text: string): string => {
  return [TEXT_RECEIVED_MESSAGE, "", `${TEXT_ECHO_PREFIX} ${text}`].join("\n");
};

export const buildPhotoReply = (fileId: string, caption: string): string => {
  const captionText = caption ? `${PHOTO_CAPTION_LABEL} ${caption}` : PHOTO_NO_CAPTION_TEXT;

  return [
    PHOTO_RECEIVED_MESSAGE,
    "",
    `${PHOTO_FILE_ID_LABEL} ${fileId}`,
    captionText,
  ].join("\n");
};

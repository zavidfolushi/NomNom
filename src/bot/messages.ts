export const START_MESSAGE = [
  "Привіт 👋",
  "",
  "📸 Надішли фото або опиши що ти їв",
  "Я порахую калорії і додам у щоденник",
  "",
  "• текст від 5 символів",
  "• не починай з /",
  "• 1 повідомлення = 1 страва",
].join("\n");

export const READY_HELPER_MESSAGE = [
  "📸 Надішли фото або опиши що ти їв",
  "Я порахую калорії і додам у щоденник",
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

export const ANALYSIS_LOADING_MESSAGE = "⏳ Аналізую...";

export const USER_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося визначити користувача. Спробуй надіслати повідомлення ще раз.";

export const AI_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося оцінити їжу зараз. Спробуй ще раз трохи пізніше.";

export const PHOTO_AI_PROCESSING_FALLBACK_MESSAGE =
  "Не вдалося оцінити фото 😔 Спробуй надіслати ще раз або додати короткий опис їжі.";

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

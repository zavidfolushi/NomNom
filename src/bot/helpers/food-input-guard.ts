const MIN_FOOD_DESCRIPTION_LENGTH = 5;
export const MAX_FOOD_INPUT_LENGTH = 500;

export const isValidFoodText = (text: string): boolean => {
  const trimmedText = text.trim();

  if (trimmedText.startsWith("/")) {
    return false;
  }

  return trimmedText.length >= MIN_FOOD_DESCRIPTION_LENGTH;
};

export const isValidPhotoCaption = (caption?: string): boolean => {
  const trimmedCaption = caption?.trim();

  if (!trimmedCaption) {
    return true;
  }

  return isValidFoodText(trimmedCaption);
};

export const isFoodInputTooLong = (text: string): boolean => {
  return text.trim().length > MAX_FOOD_INPUT_LENGTH;
};

export const isUnsupportedMultiPhotoInput = (
  mediaGroupId: string | undefined,
): mediaGroupId is string => {
  return mediaGroupId !== undefined;
};

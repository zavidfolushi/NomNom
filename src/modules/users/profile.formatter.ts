import type { Sex, UserProfile } from "@prisma/client";
import { Sex as PrismaSex } from "@prisma/client";

import { formatTimezoneLabel } from "@/lib/timezone.js";
import { formatNutritionGoalLabel } from "@/modules/users/nutrition-plan.formatter.js";

const EMPTY_VALUE = "—";

const formatAge = (age: number | null | undefined): string => {
  return age === null || age === undefined ? EMPTY_VALUE : `${age} років`;
};

const formatWeight = (weightKg: number | null | undefined): string => {
  return weightKg === null || weightKg === undefined ? EMPTY_VALUE : `${weightKg} кг`;
};

const formatHeight = (heightCm: number | null | undefined): string => {
  return heightCm === null || heightCm === undefined ? EMPTY_VALUE : `${heightCm} см`;
};

const formatSex = (sex: Sex | null | undefined): string => {
  if (sex === PrismaSex.MALE) {
    return "чоловіча";
  }

  if (sex === PrismaSex.FEMALE) {
    return "жіноча";
  }

  return EMPTY_VALUE;
};

const hasAnyProfileData = (profile: UserProfile | null): boolean => {
  if (!profile) {
    return false;
  }

  return (
    profile.age !== null ||
    profile.sex !== null ||
    profile.weightKg !== null ||
    profile.heightCm !== null ||
    profile.timezone !== null
  );
};

const isFullyFilled = (profile: UserProfile): boolean => {
  return (
    profile.age !== null &&
    profile.sex !== null &&
    profile.weightKg !== null &&
    profile.heightCm !== null &&
    profile.timezone !== null
  );
};

type ProfileWithNutritionPlan = UserProfile & {
  targetCalories: number;
  targetProteinGrams: number;
  targetFatGrams: number;
  targetCarbGrams: number;
};

const hasNutritionPlan = (
  profile: UserProfile,
): profile is ProfileWithNutritionPlan => {
  return (
    profile.isNutritionPlanCompleted &&
    profile.targetCalories !== null &&
    profile.targetProteinGrams !== null &&
    profile.targetFatGrams !== null &&
    profile.targetCarbGrams !== null
  );
};

export const isProfileEmpty = (profile: UserProfile | null): boolean => {
  return !hasAnyProfileData(profile);
};

export const isNutritionPlanConfigured = (
  profile: UserProfile | null,
): boolean => {
  return profile !== null && hasNutritionPlan(profile);
};

export const hasRequiredNutritionProfileFields = (
  profile: UserProfile | null,
): boolean => {
  return (
    profile !== null &&
    profile.age !== null &&
    profile.sex !== null &&
    profile.weightKg !== null &&
    profile.heightCm !== null
  );
};

export const formatUserProfile = (profile: UserProfile | null): string => {
  if (isProfileEmpty(profile)) {
    return [
      "👤 Твій профіль",
      "",
      "Поки що не заповнений 🙏",
    ].join("\n");
  }

  const profileData = profile;

  if (!profileData) {
    return [
      "👤 Твій профіль",
      "",
      "Поки що не заповнений 🙏",
    ].join("\n");
  }

  const isNutritionConfigured = hasNutritionPlan(profileData);
  const lines = [
    "👤 Твій профіль",
    "",
    `Вік: ${formatAge(profileData.age)}`,
    `Стать: ${formatSex(profileData.sex)}`,
    `Вага: ${formatWeight(profileData.weightKg)}`,
    `Зріст: ${formatHeight(profileData.heightCm)}`,
    `Часовий пояс: ${formatTimezoneLabel(profileData.timezone)}`,
    "",
    isNutritionConfigured
      ? `Денна ціль: ${profileData.targetCalories} ккал`
      : "Денна ціль: —",
    `Ціль: ${
      isNutritionConfigured
        ? formatNutritionGoalLabel(profileData.goal)
        : EMPTY_VALUE
    }`,
  ];

  if (isNutritionConfigured) {
    lines.push(
      `Б: ${profileData.targetProteinGrams} г • Ж: ${profileData.targetFatGrams} г • В: ${profileData.targetCarbGrams} г`,
    );
  }

  if (!isFullyFilled(profileData)) {
    lines.push("", "Заповни профіль, щоб отримувати точнішу статистику");
  }

  return lines.join("\n");
};

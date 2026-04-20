import type { Sex, UserProfile } from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";
import { captureException } from "@/lib/monitoring.js";

export const INTERNAL_TELEGRAM_IDS = ["333076636"];

export type CompleteUserProfileInput = {
  age: number;
  sex: Sex;
  weightKg: number;
  heightCm: number;
  timezone: string;
};

const resolveUserPlan = (telegramId: string): string => {
  return INTERNAL_TELEGRAM_IDS.includes(telegramId) ? "internal" : "pro";
};

const captureProfileOperation = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error: unknown) {
    captureException(error);
    throw error;
  }
};

export const getOrCreateUserProfile = async (
  userId: string,
): Promise<UserProfile> => {
  return captureProfileOperation(async () => {
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        telegramId: true,
      },
    });

    const plan = user ? resolveUserPlan(user.telegramId) : "pro";

    const existingProfile = await prisma.userProfile.findUnique({
      where: {
        userId,
      },
    });

    if (existingProfile) {
      if (existingProfile.plan !== plan) {
        return prisma.userProfile.update({
          where: {
            userId,
          },
          data: {
            plan,
          },
        });
      }

      return existingProfile;
    }

    return prisma.userProfile.create({
      data: {
        userId,
        plan,
      },
    });
  });
};

export const getUserProfile = async (
  userId: string,
): Promise<UserProfile | null> => {
  return captureProfileOperation(() => {
    return prisma.userProfile.findUnique({
      where: {
        userId,
      },
    });
  });
};

export const completeUserProfile = async (
  userId: string,
  input: CompleteUserProfileInput,
): Promise<UserProfile> => {
  return captureProfileOperation(() => {
    return prisma.userProfile.upsert({
      where: {
        userId,
      },
      create: {
        userId,
        age: input.age,
        sex: input.sex,
        weightKg: input.weightKg,
        heightCm: input.heightCm,
        timezone: input.timezone,
        isProfileCompleted: true,
      },
      update: {
        age: input.age,
        sex: input.sex,
        weightKg: input.weightKg,
        heightCm: input.heightCm,
        timezone: input.timezone,
        isProfileCompleted: true,
      },
    });
  });
};

export const updateUserTimezone = async (
  userId: string,
  timezone: string,
): Promise<UserProfile> => {
  return captureProfileOperation(() => {
    return prisma.userProfile.upsert({
      where: {
        userId,
      },
      create: {
        userId,
        timezone,
      },
      update: {
        timezone,
      },
    });
  });
};

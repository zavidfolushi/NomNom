import type { Sex, UserProfile } from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";

export type CompleteUserProfileInput = {
  age: number;
  sex: Sex;
  weightKg: number;
  heightCm: number;
};

export const getOrCreateUserProfile = async (
  userId: string,
): Promise<UserProfile> => {
  const existingProfile = await prisma.userProfile.findUnique({
    where: {
      userId,
    },
  });

  if (existingProfile) {
    return existingProfile;
  }

  return prisma.userProfile.create({
    data: {
      userId,
    },
  });
};

export const getUserProfile = async (
  userId: string,
): Promise<UserProfile | null> => {
  return prisma.userProfile.findUnique({
    where: {
      userId,
    },
  });
};

export const completeUserProfile = async (
  userId: string,
  input: CompleteUserProfileInput,
): Promise<UserProfile> => {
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
      isProfileCompleted: true,
    },
    update: {
      age: input.age,
      sex: input.sex,
      weightKg: input.weightKg,
      heightCm: input.heightCm,
      isProfileCompleted: true,
    },
  });
};

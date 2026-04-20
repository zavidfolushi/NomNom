import type { User, UserProfile, UserUsage } from "@prisma/client";

import { prisma } from "@/lib/db/prisma.js";

export type Plan = "free" | "pro" | "internal";

type UsageCheckResult = {
  allowed: boolean;
};

const DAILY_AI_REQUEST_LIMIT = 15;

const DEFAULT_PLAN: Plan = "pro";

const getTodayUTC = (): string => {
  return new Date().toISOString().slice(0, 10);
};

const isPlan = (value: string | null | undefined): value is Plan => {
  return value === "free" || value === "pro" || value === "internal";
};

const resolvePlan = (profile: UserProfile | null): Plan => {
  if (!profile) {
    return DEFAULT_PLAN;
  }

  return isPlan(profile.plan) ? profile.plan : DEFAULT_PLAN;
};

export const getOrCreateUserUsage = async (
  userId: string,
): Promise<UserUsage> => {
  const existingUsage = await prisma.userUsage.findUnique({
    where: {
      userId,
    },
  });

  if (existingUsage) {
    return existingUsage;
  }

  return prisma.userUsage.create({
    data: {
      userId,
      dailyCount: 0,
      lastResetDay: getTodayUTC(),
    },
  });
};

const getCurrentUserUsage = async (userId: string): Promise<UserUsage> => {
  const todayUTC = getTodayUTC();
  const usage = await getOrCreateUserUsage(userId);

  if (usage.lastResetDay === todayUTC) {
    return usage;
  }

  return prisma.userUsage.update({
    where: {
      userId,
    },
    data: {
      dailyCount: 0,
      lastResetDay: todayUTC,
    },
  });
};

export const checkUsageAvailable = async (
  user: User,
  profile: UserProfile | null,
): Promise<boolean> => {
  if (resolvePlan(profile) === "internal") {
    return true;
  }

  const usage = await getCurrentUserUsage(user.id);

  return usage.dailyCount < DAILY_AI_REQUEST_LIMIT;
};

export const checkAndIncrementUsage = async (
  user: User,
  profile: UserProfile | null,
): Promise<UsageCheckResult> => {
  if (!(await checkUsageAvailable(user, profile))) {
    return { allowed: false };
  }

  if (resolvePlan(profile) === "internal") {
    return { allowed: true };
  }

  await prisma.userUsage.update({
    where: {
      userId: user.id,
    },
    data: {
      dailyCount: {
        increment: 1,
      },
    },
  });

  return { allowed: true };
};

export const usageService = {
  checkAndIncrementUsage,
  checkUsageAvailable,
  getOrCreateUserUsage,
};

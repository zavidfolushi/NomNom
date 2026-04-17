import type { User } from "@prisma/client";

import { prisma } from "../../lib/db/prisma.js";
import { logger } from "../../lib/logger.js";

export const getOrCreateUser = async (telegramId: string): Promise<User> => {
  const existingUser = await prisma.user.findUnique({
    where: {
      telegramId,
    },
  });

  if (existingUser) {
    return existingUser;
  }

  const createdUser = await prisma.user.create({
    data: {
      telegramId,
    },
  });

  logger.info("User created", {
    event: "user.created",
    userId: createdUser.id,
    telegramId: createdUser.telegramId,
  });

  return createdUser;
};

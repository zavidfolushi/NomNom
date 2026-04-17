import type { Meal } from "@prisma/client";

import { prisma } from "../../lib/db/prisma.js";

type CreateMealInput = {
  userId: string;
  fileId: string | null;
  text: string | null;
};

export const createMeal = async ({ userId, fileId, text }: CreateMealInput): Promise<Meal> => {
  return prisma.meal.create({
    data: {
      userId,
      fileId,
      text,
    },
  });
};

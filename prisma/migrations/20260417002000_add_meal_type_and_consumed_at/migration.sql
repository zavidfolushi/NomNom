-- CreateEnum
CREATE TYPE "MealType" AS ENUM ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK');

-- AlterTable
ALTER TABLE "Meal"
ADD COLUMN "consumedAt" TIMESTAMP(3),
ADD COLUMN "mealType" "MealType";

-- CreateEnum
CREATE TYPE "MealStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "Meal"
ADD COLUMN "estimatedCalories" INTEGER,
ADD COLUMN "proteinGrams" INTEGER,
ADD COLUMN "fatGrams" INTEGER,
ADD COLUMN "carbGrams" INTEGER,
ADD COLUMN "mealLabel" TEXT,
ADD COLUMN "confidence" DOUBLE PRECISION,
ADD COLUMN "notes" TEXT,
ADD COLUMN "status" "MealStatus" NOT NULL DEFAULT 'PENDING';

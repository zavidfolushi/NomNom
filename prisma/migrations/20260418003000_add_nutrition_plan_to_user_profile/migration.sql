CREATE TYPE "ActivityLevel" AS ENUM ('LOW', 'MODERATE', 'MEDIUM', 'HIGH');

CREATE TYPE "NutritionGoal" AS ENUM ('MAINTENANCE', 'WEIGHT_LOSS', 'MUSCLE_GAIN');

ALTER TABLE "UserProfile"
ADD COLUMN "activityLevel" "ActivityLevel",
ADD COLUMN "goal" "NutritionGoal",
ADD COLUMN "targetCalories" INTEGER,
ADD COLUMN "targetProteinGrams" INTEGER,
ADD COLUMN "targetFatGrams" INTEGER,
ADD COLUMN "targetCarbGrams" INTEGER,
ADD COLUMN "isNutritionPlanCompleted" BOOLEAN NOT NULL DEFAULT false;

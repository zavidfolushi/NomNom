ALTER TABLE "UserProfile" ADD COLUMN "plan" TEXT NOT NULL DEFAULT 'pro';

CREATE TABLE "UserUsage" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "dailyCount" INTEGER NOT NULL DEFAULT 0,
    "lastResetDay" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserUsage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserUsage_userId_key" ON "UserUsage"("userId");

ALTER TABLE "UserUsage" ADD CONSTRAINT "UserUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

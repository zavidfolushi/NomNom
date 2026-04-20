import * as Sentry from "@sentry/node";
import "dotenv/config";

import { createBot } from "@/bot/create-bot.js";
import { logger } from "@/lib/logger.js";
import { captureException } from "@/lib/monitoring.js";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV || "development",
  sendDefaultPii: false,
});

process.on("unhandledRejection", (reason) => {
  Sentry.captureException(reason);
});

process.on("uncaughtException", (error) => {
  Sentry.captureException(error);
});

const getRequiredEnv = (name: string): string => {
  const value = process.env[name];

  if (value) {
    return value;
  }

  throw new Error(`Missing required environment variable: ${name}`);
};

const main = async (): Promise<void> => {
  const botToken = getRequiredEnv("BOT_TOKEN");
  const bot = createBot(botToken);

  logger.info("Starting NomNom bot with long polling");

  await bot.start();
};

main().catch((error: unknown) => {
  captureException(error);
  logger.error("NomNom bot failed to start", { error });
  process.exit(1);
});

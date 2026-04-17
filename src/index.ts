import "dotenv/config";

import { createBot } from "./bot/create-bot.js";
import { logger } from "./lib/logger.js";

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

  logger.info("Starting FoodSnap bot with long polling");

  await bot.start();
};

main().catch((error: unknown) => {
  logger.error("FoodSnap bot failed to start", { error });
  process.exit(1);
});

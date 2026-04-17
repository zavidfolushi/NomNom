import type { BotContext } from "../create-bot.js";

const START_MESSAGE = [
  "Привіт! Я FoodSnap.",
  "",
  "Надішли мені фото їжі, і я прийму його для майбутнього аналізу.",
  "Також можеш просто написати текстом, що ти зʼїв.",
  "",
  "До фото можна додати уточнення, наприклад:",
  "Це велика сирна піца 40 см, я зʼїв половину",
].join("\n");

export const handleStart = async (ctx: BotContext): Promise<void> => {
  await ctx.reply(START_MESSAGE);
};

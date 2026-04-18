import type { BotContext } from "@/bot/create-bot.js";
import {
  buildMainMenuKeyboard,
  buildProfileOnboardingIntroKeyboard,
} from "@/bot/helpers/menu-keyboard.js";
import { deleteStoredHelperMessage } from "@/bot/helpers/ready-message.js";
import { clearSessionMode } from "@/bot/helpers/session-state.js";
import {
  PROFILE_ONBOARDING_INTRO_MESSAGE,
  START_MESSAGE,
} from "@/bot/messages.js";
import { getOrCreateUserProfile } from "@/modules/users/profile.service.js";
import { getOrCreateUser } from "@/modules/users/user.service.js";

export const handleStart = async (ctx: BotContext): Promise<void> => {
  const telegramUserId = ctx.from?.id;

  if (!telegramUserId) {
    return;
  }

  const telegramUserIdText = String(telegramUserId);

  clearSessionMode(telegramUserIdText);
  await deleteStoredHelperMessage(ctx, telegramUserIdText);

  const user = await getOrCreateUser(telegramUserIdText);
  const profile = await getOrCreateUserProfile(user.id);

  if (!profile.isProfileCompleted) {
    await ctx.reply(PROFILE_ONBOARDING_INTRO_MESSAGE, {
      reply_markup: buildProfileOnboardingIntroKeyboard(),
    });
    return;
  }

  await ctx.reply(START_MESSAGE, {
    reply_markup: buildMainMenuKeyboard(),
  });
};

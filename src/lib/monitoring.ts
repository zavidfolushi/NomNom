import * as Sentry from "@sentry/node";

type BotExceptionContext = {
  updateId: number;
  telegramUserId?: number;
};

export function captureException(error: unknown): void {
  Sentry.captureException(error);
}

export function captureBotException(
  error: unknown,
  context: BotExceptionContext,
): void {
  Sentry.withScope((scope) => {
    scope.setTag("source", "telegram_bot");
    scope.setExtra("updateId", context.updateId);

    if (context.telegramUserId !== undefined) {
      scope.setExtra("telegramUserId", context.telegramUserId);
    }

    Sentry.captureException(error);
  });
}

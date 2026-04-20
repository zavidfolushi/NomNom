import { prisma } from "@/lib/db/prisma.js";
import { logger } from "@/lib/logger.js";
import { captureException } from "@/lib/monitoring.js";

export type AiUsageEventType = "TEXT_PARSE" | "PHOTO_PARSE" | "CORRECTION";

export type RecordAiUsageInput = {
  userId: string;
  type: AiUsageEventType;
  model: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  estimatedCostUsd?: number | null;
  wasSuccessful: boolean;
};

const toDecimalString = (value: number | null | undefined): string | null => {
  if (value == null || !Number.isFinite(value)) {
    return null;
  }

  return value.toFixed(6);
};

export const recordAiUsageEvent = async (
  input: RecordAiUsageInput,
): Promise<void> => {
  try {
    await prisma.aiUsageEvent.create({
      data: {
        userId: input.userId,
        type: input.type,
        model: input.model,
        inputTokens: input.inputTokens ?? null,
        outputTokens: input.outputTokens ?? null,
        totalTokens: input.totalTokens ?? null,
        estimatedCostUsd: toDecimalString(input.estimatedCostUsd),
        wasSuccessful: input.wasSuccessful,
      },
    });
  } catch (error: unknown) {
    captureException(error);
    logger.error("AI usage event persistence failed", {
      event: "ai.usage_event.persistence.failed",
      error,
      userId: input.userId,
      type: input.type,
      model: input.model,
    });
  }
};

type CalculateAiCostInput = {
  model: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
};

type ModelPricing = {
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
};

const TOKENS_PER_MILLION = 1_000_000;

const MODEL_PRICING_USD: Record<string, ModelPricing> = {
  "gpt-4.1-mini": {
    inputUsdPerMillionTokens: 0.4,
    outputUsdPerMillionTokens: 1.6,
  },
  "gpt-4.1": {
    inputUsdPerMillionTokens: 2,
    outputUsdPerMillionTokens: 8,
  },
};

export const calculateEstimatedAiCostUsd = ({
  model,
  inputTokens,
  outputTokens,
}: CalculateAiCostInput): number | null => {
  const pricing = MODEL_PRICING_USD[model];

  if (!pricing || inputTokens == null || outputTokens == null) {
    return null;
  }

  const inputCost =
    (inputTokens / TOKENS_PER_MILLION) * pricing.inputUsdPerMillionTokens;
  const outputCost =
    (outputTokens / TOKENS_PER_MILLION) * pricing.outputUsdPerMillionTokens;

  return inputCost + outputCost;
};

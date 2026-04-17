import OpenAI from "openai";

let openaiClient: OpenAI | null = null;

const getOpenAiApiKey = (): string => {
  const apiKey = process.env.OPENAI_API_KEY;

  if (apiKey) {
    return apiKey;
  }

  throw new Error("Missing required environment variable: OPENAI_API_KEY");
};

export const getOpenAiClient = (): OpenAI => {
  if (openaiClient) {
    return openaiClient;
  }

  openaiClient = new OpenAI({
    apiKey: getOpenAiApiKey(),
  });

  return openaiClient;
};

import { getAIStatusInfo, getEnv } from "../env";
import { OpenAIProvider } from "./openai";
import { AnthropicProvider } from "./anthropic";
import { GeminiProvider } from "./gemini";
import { buildDeterministicAnalysis, buildDeterministicResearchAnswer } from "./deterministic";
import type {
  AIProvider,
  ArticleAnalysisInput,
  ArticleAnalysisResult,
  ResearchAnswerResult,
  ResearchContextItem,
} from "./types";
import { logger } from "../logger";

export type {
  AIProvider,
  ArticleAnalysisInput,
  ArticleAnalysisResult,
  ResearchAnswerResult,
  ResearchContextItem,
};

export function getActiveAIProvider(): AIProvider | null {
  const status = getAIStatusInfo();
  const env = getEnv();
  if (!status.configured) return null;

  if (status.activeProvider === "openai") {
    const key = env.OPENAI_API_KEY || env.AI_API_KEY;
    if (!key) return null;
    return new OpenAIProvider({
      apiKey: key,
      baseUrl: env.AI_BASE_URL || "https://api.openai.com/v1",
      model: env.AI_MODEL || "gpt-4o-mini",
    });
  }

  if (status.activeProvider === "anthropic") {
    const key = env.ANTHROPIC_API_KEY || env.AI_API_KEY;
    if (!key) return null;
    return new AnthropicProvider({
      apiKey: key,
      model: env.AI_MODEL || "claude-3-5-sonnet-latest",
    });
  }

  if (status.activeProvider === "gemini") {
    const key = env.GEMINI_API_KEY || env.AI_API_KEY;
    if (!key) return null;
    return new GeminiProvider({
      apiKey: key,
      model: env.AI_MODEL || "gemini-2.0-flash",
    });
  }

  return null;
}

export async function analyzeArticleWithFallback(
  input: ArticleAnalysisInput
): Promise<ArticleAnalysisResult> {
  const provider = getActiveAIProvider();
  if (!provider) {
    return buildDeterministicAnalysis(input);
  }

  try {
    return await provider.analyzeArticle(input);
  } catch (err) {
    logger.warn("AI analysis failed; falling back to deterministic extraction", {
      provider: provider.name,
      error: err instanceof Error ? err.message : String(err),
    });
    const fallback = buildDeterministicAnalysis(input);
    fallback.confidenceNote = `AI provider (${provider.name}) returned an error, so deterministic source extraction was used instead. Original source link preserved.`;
    return fallback;
  }
}

export async function answerResearchWithFallback(
  question: string,
  context: ResearchContextItem[]
): Promise<ResearchAnswerResult> {
  const provider = getActiveAIProvider();
  if (!provider) {
    return buildDeterministicResearchAnswer(question, context);
  }

  try {
    return await provider.answerResearchQuestion(question, context);
  } catch (err) {
    logger.warn("AI research call failed; falling back to deterministic retrieval", {
      provider: provider.name,
      error: err instanceof Error ? err.message : String(err),
    });
    const fallback = buildDeterministicResearchAnswer(question, context);
    fallback.answer += `\n\n*(Note: Live call to ${provider.name} failed; displaying grounded database records.)*`;
    return fallback;
  }
}

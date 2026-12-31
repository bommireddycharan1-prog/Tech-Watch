import { getAIStatusInfo, getEnv } from "../env";
import { OpenAIProvider } from "./openai";
import { AnthropicProvider } from "./anthropic";
import { GeminiProvider } from "./gemini";
import { generateWithKeyPool } from "./pool";
import { parseJsonFromLLM } from "./parser";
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
      model: env.AI_MODEL || "gemini-2.5-flash",
    });
  }

  return null;
}

export async function analyzeArticleWithFallback(
  input: ArticleAnalysisInput
): Promise<ArticleAnalysisResult> {
  // Always try the multi-key failover pool first (supports Settings DB keys + ENV fallback + Gemini model failover)
  const poolResult = await generateWithKeyPool({
    system: `You are a senior technology intelligence analyst for TECH WATCH.
Analyze strictly using evidence from the provided article. Never invent benchmarks or pricing.
Return ONLY valid JSON with keys: summary, keyPoints (string[]), whatChanged, whyItMatters, whoIsAffected, whatsNext, glossary ([{term, explanation}]), opportunities, implications, confidenceNote.`,
    user: `Title: ${input.title}
Source: ${input.sourceName}
Published: ${input.publishedAt}
URL: ${input.url}
Summary: ${input.summary}
Content: ${(input.content || "").slice(0, 4000)}
Related titles: ${(input.relatedTitles || []).join(" | ")}`,
    jsonMode: false,
  });

  if (poolResult?.text) {
    const parsed = parseJsonFromLLM(poolResult.text);
    return {
      method: "AI",
      provider: poolResult.provider,
      model: poolResult.model,
      summary: parsed.summary || input.summary,
      keyPoints: parsed.keyPoints || [],
      whatChanged: parsed.whatChanged || "See original announcement for full change details.",
      whyItMatters: parsed.whyItMatters || "Monitor impact on relevant AI and software teams.",
      whoIsAffected: parsed.whoIsAffected || "Technology teams monitoring this domain.",
      whatsNext: parsed.whatsNext || "Track official follow-up updates.",
      glossary: parsed.glossary || [],
      opportunities: parsed.opportunities || "Evaluate practical implications against your roadmap.",
      implications: parsed.implications || parsed.whyItMatters || "",
      confidenceNote:
        parsed.confidenceNote ||
        `Analyzed by ${poolResult.provider} (${poolResult.model}). Verify claims against the original source.`,
    };
  }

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
  const contextBlock = context
    .map(
      (item, i) =>
        `[${i + 1}] (${item.type}, ${item.date}, ${item.source}) ${item.title}\n${item.snippet}\nURL: ${item.url || "N/A"}`
    )
    .join("\n\n");

  const poolResult = await generateWithKeyPool({
    system:
      "You are the TECH WATCH Research Analyst. Answer using ONLY the collected records below. Cite [1], [2], include dates, distinguish facts from predictions, and note uncertainty clearly.",
    user: `Question: ${question}\n\nCollected Intelligence Records:\n${contextBlock || "No matching records yet."}`,
    jsonMode: false,
  });

  if (poolResult?.text) {
    return {
      answer: poolResult.text,
      method: "AI",
      provider: poolResult.provider,
      model: poolResult.model,
      citations: context.slice(0, 8).map((c) => ({
        title: c.title,
        url: c.url,
        source: c.source,
        date: c.date,
        type: c.type,
      })),
    };
  }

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

import { getAIStatusInfo, getEnv } from "../env";
import { OpenAIProvider } from "./openai";
import { AnthropicProvider } from "./anthropic";
import { GeminiProvider } from "./gemini";
import { generateWithKeyPool, getAIRouting } from "./pool";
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
  const routes = await getAIRouting();
  const pinnedId = routes.article_analysis;

  // Try strict routed key (if configured in Settings) or the multi-key failover pool
  const poolResult = await generateWithKeyPool({
    purpose: "article_analysis",
    system: `You are a concise, clear technology analyst for TECH WATCH.
Use ONLY evidence from the provided article. Write in SIMPLE, EVERYDAY ENGLISH with complete details so the user understands everything without opening the source link.
Return ONLY valid JSON:
{"summary":"2-3 simple sentences","implications":"2-4 short paragraphs with full step-by-step details","keyPoints":["5-6 clear points"],"whatChanged":"before vs after","whyItMatters":"plain impact","whoIsAffected":"specific groups","whatsNext":"what to watch next","opportunities":"practical takeaways","glossary":[{"term":"","explanation":""}],"confidenceNote":"1 short note"}`,
    user: `Title: ${input.title}
Source: ${input.sourceName}
Published: ${input.publishedAt}
Summary: ${input.summary}
Content: ${(input.content || "").slice(0, 4500)}`,
    jsonMode: true,
  });

  if (!poolResult?.text && poolResult?.error) {
    const fallback = buildDeterministicAnalysis(input);
    fallback.confidenceNote = poolResult.strictRouted
      ? `Selected AI key error (${poolResult.provider.toUpperCase()} • ${poolResult.label}): ${poolResult.error}. No other provider was used because strict routing is enabled.`
      : `AI provider error: ${poolResult.error}. Check your keys under Settings → AI API Keys.`;
    return fallback;
  }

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
        `Analyzed by ${poolResult.provider} (${poolResult.model}${poolResult.label ? ` • ${poolResult.label}` : ""}). Verify claims against the original source.`,
    };
  }

  // If the user strictly pinned a specific key for Article Analysis, do NOT silently switch to another provider
  if (pinnedId) {
    const fallback = buildDeterministicAnalysis(input);
    fallback.confidenceNote =
      "The AI key selected for Article Analysis in Settings failed or is paused. No other provider was used because strict routing is enabled.";
    return fallback;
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
  const routes = await getAIRouting();
  const pinnedId = routes.research;

  const contextBlock = context
    .map(
      (item, i) =>
        `[${i + 1}] (${item.type}, ${item.date}, ${item.source}) ${item.title}\n${item.snippet}\nURL: ${item.url || "N/A"}`
    )
    .join("\n\n");

  const poolResult = await generateWithKeyPool({
    purpose: "research",
    system:
      "You are the TECH WATCH Research Analyst. Answer using ONLY the collected records below. Cite [1], [2], include dates, distinguish facts from predictions, and note uncertainty clearly.",
    user: `Question: ${question}\n\nCollected Intelligence Records:\n${contextBlock || "No matching records yet."}`,
    jsonMode: false,
  });

  if (!poolResult?.text && poolResult?.error) {
    const fallback = buildDeterministicResearchAnswer(question, context);
    fallback.answer += `\n\n*(Note: ${poolResult.strictRouted ? `Strict routing error on ${poolResult.provider.toUpperCase()} (${poolResult.label}): ` : "AI provider error: "}${poolResult.error}.)*`;
    return fallback;
  }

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

  if (pinnedId) {
    const fallback = buildDeterministicResearchAnswer(question, context);
    fallback.answer +=
      "\n\n*(Note: The AI key selected for Research Engine in Settings failed or is paused. No other provider was used because strict routing is enabled.)*";
    return fallback;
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

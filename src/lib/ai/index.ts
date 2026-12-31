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
    system: `You are a senior technology intelligence analyst and clear teacher for TECH WATCH.
Analyze strictly using evidence from the provided article. Never invent benchmarks, prices, or facts not supported by the article.
Write everything in SIMPLE, CLEAR, EVERYDAY ENGLISH so anyone can understand the complete article without having to open the source link.
Return ONLY valid JSON with these exact keys:
- summary: 2-4 simple sentences explaining what this article is about from start to finish.
- implications: Detailed simple walkthrough (3-5 short paragraphs separated by \\n\\n) explaining EVERY important detail of the article step by step in plain language.
- keyPoints: string[] of 5-8 clear, specific takeaways covering every important fact in the article.
- whatChanged: Clear before-vs-after explanation of what is new or changed.
- whyItMatters: Why this matters in plain words (business, security, developer, or everyday user impact).
- whoIsAffected: Specific companies, developers, teams, or everyday users affected and how.
- whatsNext: What is likely to happen next or what to watch for.
- opportunities: Practical takeaways, actions, or opportunities readers should consider.
- glossary: [{term, explanation}] explaining every technical term in the article simply.
- confidenceNote: One sentence noting verification limits.`,
    user: `Title: ${input.title}
Source: ${input.sourceName}
Published: ${input.publishedAt}
URL: ${input.url}
Summary: ${input.summary}
Content: ${(input.content || "").slice(0, 8000)}
Related titles: ${(input.relatedTitles || []).join(" | ")}`,
    jsonMode: true,
  });

  if (poolResult?.strictRouted && !poolResult.text && poolResult.error) {
    const fallback = buildDeterministicAnalysis(input);
    fallback.confidenceNote = `Strict routing error on ${poolResult.provider.toUpperCase()} (${poolResult.label}): ${poolResult.error}. No other provider was used.`;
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

  if (poolResult?.strictRouted && !poolResult.text && poolResult.error) {
    const fallback = buildDeterministicResearchAnswer(question, context);
    fallback.answer += `\n\n*(Note: Strict routing error on ${poolResult.provider.toUpperCase()} (${poolResult.label}): ${poolResult.error}. No other provider was used.)*`;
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

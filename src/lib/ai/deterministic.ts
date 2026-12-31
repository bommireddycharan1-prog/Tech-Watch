import type {
  ArticleAnalysisInput,
  ArticleAnalysisResult,
  ResearchAnswerResult,
  ResearchContextItem,
} from "./types";
import { extractEntities } from "../pipeline/extract-entities";

const TERM_GLOSSARY: Record<string, string> = {
  CVE: "Common Vulnerabilities and Exposures — a public identifier for a disclosed cybersecurity vulnerability.",
  LLM: "Large Language Model — a neural network trained on large text corpora for language tasks.",
  RAG: "Retrieval-Augmented Generation — grounding model outputs with retrieved source documents.",
  API: "Application Programming Interface — a documented contract for software systems to communicate.",
  SDK: "Software Development Kit — libraries and tools for integrating with a platform or service.",
  GPU: "Graphics Processing Unit — massively parallel processor widely used for AI training and inference.",
  Kubernetes: "Open-source container orchestration platform for automating deployment and scaling.",
  "open-weight": "Model weights are publicly downloadable, though licensing terms vary from full OSI open source.",
  quantization: "Reducing numerical precision of model weights to lower memory usage and improve inference speed.",
  multimodal: "AI models capable of processing or generating multiple data types such as text, image, audio, or video.",
};

/**
 * Transparent extractive fallback when no external AI provider credentials are configured.
 * Explicitly labeled DETERMINISTIC — never pretends to be LLM-generated analysis.
 */
export function buildDeterministicAnalysis(input: ArticleAnalysisInput): ArticleAnalysisResult {
  const combined = `${input.title}. ${input.summary} ${input.content || ""}`.trim();
  const sentences = combined
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25 && s.length < 360);

  const uniquePoints: string[] = [];
  for (const s of sentences) {
    const norm = s.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      norm.length > 12 &&
      !uniquePoints.some((p) => {
        const pn = p.toLowerCase().replace(/[^a-z0-9]/g, "");
        return pn === norm || pn.includes(norm.slice(0, 32)) || norm.includes(pn.slice(0, 32));
      })
    ) {
      uniquePoints.push(s);
    }
    if (uniquePoints.length >= 4) break;
  }

  const entities = extractEntities(combined);
  const glossary: Array<{ term: string; explanation: string }> = [];
  const lower = combined.toLowerCase();
  for (const [term, explanation] of Object.entries(TERM_GLOSSARY)) {
    if (lower.includes(term.toLowerCase())) {
      glossary.push({ term, explanation });
    }
    if (glossary.length >= 4) break;
  }

  const cleanSummary =
    /trending on hacker news/i.test(input.summary) && input.content && input.content.length > 80
      ? input.content.slice(0, 420).trim()
      : input.summary || uniquePoints[0] || input.title;

  return {
    method: "DETERMINISTIC",
    provider: "local-extractive",
    model: null,
    summary: cleanSummary,
    keyPoints: uniquePoints,
    whatChanged:
      "Extracted directly from the linked webpage. Enable an active AI key in Settings → AI API Keys for deeper comparison.",
    whyItMatters:
      entities.length > 0
        ? `Directly references ${entities.slice(0, 5).join(", ")}. Evaluate impact against your watchlist and stack.`
        : "Published by a monitored source; review the excerpt above or enable an active AI key in Settings.",
    whoIsAffected:
      entities.length > 0
        ? `Teams building with or competing alongside ${entities.slice(0, 4).join(", ")}.`
        : "Readers and teams following this topic.",
    whatsNext:
      "Add or enable an active AI key in Settings → AI API Keys and test it with Test Key for full ChatGPT-style synthesis.",
    glossary,
    opportunities:
      "Enable an active AI key in Settings → AI API Keys to generate opportunity notes.",
    implications:
      input.content && input.content.length > 120
        ? input.content.slice(0, 1400).trim()
        : input.relatedTitles && input.relatedTitles.length > 0
          ? `Related collected developments include: ${input.relatedTitles.slice(0, 3).join("; ")}.`
          : "No active AI key responded; displaying extracted source text only.",
    confidenceNote:
      "SOURCE EXTRACT (No AI provider active or key returned an error). Text was extracted directly from the linked article — no LLM inference was performed.",
  };
}

export function buildDeterministicResearchAnswer(
  question: string,
  context: ResearchContextItem[]
): ResearchAnswerResult {
  if (context.length === 0) {
    return {
      answer: `No matching records were found in the currently collected TECH WATCH database for "${question}".\n\nNext steps:\n- Run source ingestion from the Admin Dashboard (or \`npm run ingest\`) to collect live intelligence.\n- Broaden your query keywords.\n\n*Note: No external AI provider is configured (AI_PROVIDER=none), so this search used local database matching only.*`,
      method: "DETERMINISTIC_RAG",
      provider: "local-retrieval",
      model: null,
      citations: [],
    };
  }

  const lines = context.slice(0, 8).map(
    (item, idx) =>
      `**[${idx + 1}] ${item.title}** (${item.type} · ${item.source} · ${item.date})\n${item.snippet.slice(0, 260)}${item.snippet.length > 260 ? "…" : ""}`
  );

  const answer = `Found **${context.length}** relevant collected records matching your query *"${question}"*.\n\n${lines.join("\n\n")}\n\n---\n*Transparency note: No external AI provider is configured (\`AI_PROVIDER=none\`). These results were retrieved directly from your collected database without LLM synthesis. Configure \`OPENAI_API_KEY\`, \`ANTHROPIC_API_KEY\`, or \`GEMINI_API_KEY\` in \`.env\` to enable synthesized analytical answers with citations.*`;

  return {
    answer,
    method: "DETERMINISTIC_RAG",
    provider: "local-retrieval",
    model: null,
    citations: context.slice(0, 8).map((c) => ({
      title: c.title,
      url: c.url,
      source: c.source,
      date: c.date,
      type: c.type,
    })),
  };
}

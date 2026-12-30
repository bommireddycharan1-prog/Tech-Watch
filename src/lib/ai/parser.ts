export interface ParsedAnalysisJson {
  summary?: string;
  keyPoints?: string[];
  whatChanged?: string;
  whyItMatters?: string;
  whoIsAffected?: string;
  whatsNext?: string;
  glossary?: Array<{ term: string; explanation: string }>;
  opportunities?: string;
  implications?: string;
  confidenceNote?: string;
}

export function parseJsonFromLLM(raw: string): ParsedAnalysisJson {
  if (!raw) return {};

  // Strip markdown code fences if present
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let obj: Record<string, unknown> = {};
  try {
    obj = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return { summary: cleaned.slice(0, 500) };
    try {
      obj = JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      return { summary: cleaned.slice(0, 500) };
    }
  }

  const str = (v: unknown) => (typeof v === "string" ? v.trim() : undefined);
  const strArr = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())
      : undefined;

  const glossary = Array.isArray(obj.glossary)
    ? obj.glossary
        .filter(
          (g): g is { term: string; explanation: string } =>
            Boolean(g) &&
            typeof g === "object" &&
            typeof (g as Record<string, unknown>).term === "string" &&
            typeof (g as Record<string, unknown>).explanation === "string"
        )
        .map((g) => ({ term: g.term.trim(), explanation: g.explanation.trim() }))
    : undefined;

  return {
    summary: str(obj.summary),
    keyPoints: strArr(obj.keyPoints),
    whatChanged: str(obj.whatChanged),
    whyItMatters: str(obj.whyItMatters),
    whoIsAffected: str(obj.whoIsAffected),
    whatsNext: str(obj.whatsNext),
    glossary,
    opportunities: str(obj.opportunities),
    implications: str(obj.implications),
    confidenceNote: str(obj.confidenceNote),
  };
}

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

function stripReasoningBlocks(raw: string): string {
  return raw
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "")
    .replace(/<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi, "")
    .replace(/<\/?(?:think|reasoning)>/gi, "")
    .trim();
}

export function parseJsonFromLLM(raw: string): ParsedAnalysisJson {
  if (!raw) return {};

  // Strip reasoning blocks (e.g. gpt-oss / deepseek-r1) & markdown code fences
  const withoutThink = stripReasoningBlocks(raw);
  const cleaned = withoutThink
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!cleaned) return {};

  let obj: Record<string, unknown> | null = null;
  try {
    obj = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        obj = JSON.parse(match[0]) as Record<string, unknown>;
      } catch {
        obj = null;
      }
    }
  }

  // If the model returned readable plain text / markdown instead of JSON,
  // keep the ACTUAL explanation instead of returning an empty object {}.
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    const firstPara = cleaned.split(/\n{2,}/)[0]?.trim() || cleaned.slice(0, 420);
    return {
      summary: firstPara.slice(0, 420),
      implications: cleaned.slice(0, 6000),
    };
  }

  const pickStr = (...keys: string[]) => {
    for (const k of keys) {
      const v = obj![k];
      if (typeof v === "string" && v.trim().length > 0) return v.trim();
    }
    return undefined;
  };

  const pickStrArr = (...keys: string[]) => {
    for (const k of keys) {
      const v = obj![k];
      if (Array.isArray(v)) {
        const items = v
          .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          .map((x) => x.trim());
        if (items.length > 0) return items;
      }
    }
    return undefined;
  };

  const rawGlossary = obj.glossary;
  const glossary = Array.isArray(rawGlossary)
    ? rawGlossary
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
    summary: pickStr("summary", "overview", "simpleSummary", "simple_summary"),
    keyPoints: pickStrArr("keyPoints", "key_points", "takeaways", "bullets"),
    whatChanged: pickStr("whatChanged", "what_changed", "changes"),
    whyItMatters: pickStr("whyItMatters", "why_it_matters", "significance"),
    whoIsAffected: pickStr("whoIsAffected", "who_is_affected", "affected"),
    whatsNext: pickStr("whatsNext", "whats_next", "nextSteps", "next_steps"),
    glossary,
    opportunities: pickStr("opportunities", "practicalTakeaways", "practical_takeaways"),
    implications: pickStr(
      "implications",
      "detailedExplanation",
      "detailed_explanation",
      "details",
      "explanation",
      "breakdown"
    ),
    confidenceNote: pickStr("confidenceNote", "confidence_note", "note"),
  };
}

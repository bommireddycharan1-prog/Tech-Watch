import { describe, it, expect } from "vitest";
import {
  canonicalizeUrl,
  computeContentHash,
  isNearDuplicate,
  jaccardSimilarity,
} from "@/lib/pipeline/normalize";
import { computeImportance, inferCategorySlug } from "@/lib/pipeline/categorize";
import { extractEntities, matchCompanySlug, matchTechnologies } from "@/lib/pipeline/extract-entities";

describe("Data Normalization & Duplicate Detection", () => {
  it("strips UTM and tracking parameters and trailing slashes", () => {
    const cleaned = canonicalizeUrl(
      "https://openai.com/news/test/?utm_source=rss&utm_medium=feed&ref=hn#top"
    );
    expect(cleaned).toBe("https://openai.com/news/test");
  });

  it("produces deterministic content hashes regardless of punctuation", () => {
    const h1 = computeContentHash("OpenAI Launches New Reasoning Model!");
    const h2 = computeContentHash("openai launches new reasoning model");
    expect(h1).toBe(h2);
  });

  it("detects near-duplicate titles using Jaccard similarity", () => {
    const a = "Anthropic releases Claude 4 Sonnet for developers with lower pricing";
    const b = "Anthropic releases Claude 4 Sonnet for developers with lower API pricing";
    expect(jaccardSimilarity(a, b)).toBeGreaterThan(0.8);
    expect(isNearDuplicate(a, b)).toBe(true);
    expect(isNearDuplicate(a, "SpaceX launches Falcon 9 satellite mission")).toBe(false);
  });
});

describe("Categorization & Importance Scoring", () => {
  it("infers cybersecurity for CVE advisories", () => {
    expect(inferCategorySlug("Critical zero-day vulnerability CVE-2026-1234 actively exploited")).toBe(
      "cybersecurity"
    );
  });

  it("infers artificial-intelligence for LLM announcements", () => {
    expect(inferCategorySlug("OpenAI announces multimodal reasoning language model")).toBe(
      "artificial-intelligence"
    );
  });

  it("scores critical security issues higher than opinion pieces", () => {
    const crit = computeImportance("Critical vulnerability CVE-2026-9999 actively exploited zero-day", true);
    const low = computeImportance("Weekly roundup opinion podcast recap", false);
    expect(crit.level).toBe("CRITICAL");
    expect(crit.score).toBeGreaterThan(low.score);
  });
});

describe("Entity Extraction", () => {
  it("matches tracked companies accurately", () => {
    expect(matchCompanySlug("Google DeepMind publishes Gemini benchmark")).toBe("google");
    expect(matchCompanySlug("Anthropic updates Claude developer docs")).toBe("anthropic");
    expect(matchCompanySlug("Unrelated local weather update")).toBeNull();
  });

  it("extracts multiple entities and emerging technologies", () => {
    const entities = extractEntities("NVIDIA and Microsoft release open-weight AI agent tools on Kubernetes");
    expect(entities).toContain("NVIDIA");
    expect(entities).toContain("Microsoft");
    expect(entities).toContain("AI Agents");
    expect(matchTechnologies("Building MCP server for coding agent").length).toBeGreaterThan(0);
  });
});

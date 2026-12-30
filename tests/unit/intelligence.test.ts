import { describe, it, expect } from "vitest";
import { detectModelChanges, detectRepoChanges } from "@/lib/pipeline/change-detect";
import { calculateTrendScore } from "@/lib/pipeline/trend-score";
import { parseJsonFromLLM } from "@/lib/ai/parser";
import { buildDeterministicAnalysis } from "@/lib/ai/deterministic";
import { parseFeedXml } from "@/lib/sources/rss";
import { extractKeywordsFromObjective } from "@/lib/pipeline/agent-runner";

describe("Change Detection", () => {
  it("detects AI model pricing, quota, and deprecation changes without false positives", () => {
    const existing = {
      id: "m1",
      name: "Test Model",
      inputPricePerM: 2.0,
      outputPricePerM: 8.0,
      contextWindow: 128000,
      hasFreeTier: false,
      isDeprecated: false,
      docsUrl: "https://example.com/docs",
    };

    const unchanged = detectModelChanges(existing, {
      inputPricePerM: 2.00001, // floating point noise
      outputPricePerM: 8.0,
      contextWindow: 128000,
      hasFreeTier: false,
    });
    expect(unchanged).toHaveLength(0);

    const changed = detectModelChanges(existing, {
      inputPricePerM: 1.0,
      outputPricePerM: 4.0,
      contextWindow: 200000,
      hasFreeTier: true,
      isDeprecated: true,
    });
    expect(changed.length).toBe(5);
    expect(changed.some((c) => c.changeType === "PRICE_CHANGE")).toBe(true);
    expect(changed.some((c) => c.changeType === "QUOTA_CHANGE")).toBe(true);
    expect(changed.some((c) => c.changeType === "DEPRECATION" && c.impact === "CRITICAL")).toBe(true);
  });

  it("detects repository license and release changes", () => {
    const changes = detectRepoChanges(
      { id: "r1", fullName: "org/repo", stars: 100, license: "MIT", latestRelease: "v1.0.0", url: "https://github.com/org/repo" },
      { stars: 120, license: "Apache-2.0", latestRelease: "v2.0.0", url: "https://github.com/org/repo" }
    );
    expect(changes).toHaveLength(2);
  });
});

describe("Explainable Trend Scoring", () => {
  it("scores frequent, diverse, recent signals higher than stale single-source signals", () => {
    const hot = calculateTrendScore({
      signalCount: 15,
      uniqueSources: 5,
      newestTimestampMs: Date.now() - 3600_000,
      recent7dCount: 12,
      priorCount: 3,
    });
    const stale = calculateTrendScore({
      signalCount: 1,
      uniqueSources: 1,
      newestTimestampMs: Date.now() - 30 * 86_400_000,
      recent7dCount: 0,
      priorCount: 1,
    });
    expect(hot.trendScore).toBeGreaterThan(stale.trendScore);
    expect(hot.confidence).toBe("HIGH");
    expect(stale.confidence).toBe("LOW");
    expect(hot.trendScore).toBeLessThanOrEqual(100);
  });
});

describe("AI Parser & Deterministic Fallback", () => {
  it("parses JSON wrapped in markdown fences", () => {
    const raw = '```json\n{"summary":"Test summary","keyPoints":["A","B"],"glossary":[{"term":"LLM","explanation":"Model"}]}\n```';
    const parsed = parseJsonFromLLM(raw);
    expect(parsed.summary).toBe("Test summary");
    expect(parsed.keyPoints).toEqual(["A", "B"]);
    expect(parsed.glossary?.[0].term).toBe("LLM");
  });

  it("never pretends deterministic analysis is AI", () => {
    const res = buildDeterministicAnalysis({
      title: "NVIDIA releases new GPU for LLM inference",
      summary: "New hardware supports faster quantization and API serving.",
      sourceName: "NVIDIA Blog",
      url: "https://nvidia.com/blog",
      publishedAt: "2026-12-30",
    });
    expect(res.method).toBe("DETERMINISTIC");
    expect(res.provider).toBe("local-extractive");
    expect(res.confidenceNote.toLowerCase()).toContain("no ai provider");
  });
});

describe("RSS/Atom XML Parsing & Agent Keywords", () => {
  it("parses valid RSS 2.0 XML safely", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Test</title><item><title>Hello World &amp; AI</title><link>https://example.com/post-1</link><description>&lt;p&gt;Clean summary text.&lt;/p&gt;</description><pubDate>Mon, 30 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
    const items = parseFeedXml(xml, "Test Source");
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Hello World & AI");
    expect(items[0].summary).toBe("Clean summary text.");
  });

  it("extracts useful keywords from natural language research objectives", () => {
    const kws = extractKeywordsFromObjective("Monitor all new free AI image-generation APIs and coding agents");
    expect(kws).toContain("free");
    expect(kws).toContain("coding");
    expect(kws).toContain("agents");
  });
});

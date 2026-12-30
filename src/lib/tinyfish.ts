import { XMLParser } from "fast-xml-parser";
import { logger } from "./logger";
import { stripHtml } from "./security";

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  parseTagValue: false,
});

/**
 * Live web search powered by TinyFish when TINYFISH_API_KEY is configured,
 * with automatic fallback to live public Google News RSS search so real-time
 * answers work immediately with zero API key required.
 */
export async function liveWebSearch(query: string): Promise<{
  results: WebSearchResult[];
  provider: "tinyfish" | "live-rss" | "none";
}> {
  const cleanQuery = query.trim().slice(0, 160);
  if (!cleanQuery) return { results: [], provider: "none" };

  // 1. Primary: TinyFish API (when TINYFISH_API_KEY is configured)
  const apiKey = process.env.TINYFISH_API_KEY?.trim();
  const baseUrl = (process.env.TINYFISH_API_URL?.trim() || "https://api.tinyfish.ai").replace(/\/+$/, "");

  if (apiKey && !apiKey.startsWith("replace-with-")) {
    try {
      const res = await fetch(`${baseUrl}/v1/search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ query: cleanQuery, max_results: 5 }),
        signal: AbortSignal.timeout(10_000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; snippet?: string; content?: string; source?: string }>;
          data?: Array<{ title?: string; url?: string; snippet?: string; content?: string; source?: string }>;
        };
        const items = data.results || data.data || [];
        const mapped = items
          .filter((it) => it.title && it.url)
          .slice(0, 5)
          .map((it) => ({
            title: String(it.title).slice(0, 200),
            url: String(it.url),
            snippet: stripHtml(it.snippet || it.content || "").slice(0, 260),
            source: it.source || "TinyFish Web Search",
          }));

        if (mapped.length > 0) {
          return { results: mapped, provider: "tinyfish" };
        }
      } else {
        logger.warn("TinyFish API returned non-OK status; falling back to live RSS search", {
          status: res.status,
        });
      }
    } catch (err) {
      logger.warn("TinyFish search error; falling back to live RSS search", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 2. Fallback: Live public Google News RSS search (zero key required, real-time web results)
  try {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(rssUrl, {
      headers: { "User-Agent": "TechWatch-Assistant/1.0" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (!res.ok) return { results: [], provider: "none" };
    const xml = await res.text();
    const parsed = xmlParser.parse(xml) as {
      rss?: { channel?: { item?: Record<string, unknown> | Record<string, unknown>[] } };
    };
    const rawItems = parsed.rss?.channel?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    const results: WebSearchResult[] = list
      .slice(0, 5)
      .map((item) => {
        const rawSource = item.source;
        const sourceText =
          typeof rawSource === "string"
            ? rawSource
            : rawSource && typeof rawSource === "object" && typeof (rawSource as Record<string, unknown>)["#text"] === "string"
              ? String((rawSource as Record<string, unknown>)["#text"])
              : "Live Web News";
        return {
          title: stripHtml(String(item.title || "")).slice(0, 200),
          url: String(item.link || ""),
          snippet: stripHtml(String(item.description || item.title || "")).slice(0, 240),
          source: stripHtml(sourceText),
        };
      })
      .filter((r) => r.title && r.url);

    return { results, provider: results.length > 0 ? "live-rss" : "none" };
  } catch {
    return { results: [], provider: "none" };
  }
}

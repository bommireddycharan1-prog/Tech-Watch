import { sanitizeExternalUrl } from "../security";
import { truncate } from "../utils";
import { FETCH_HEADERS, type AdapterResult, type NormalizedArticleInput } from "./types";

interface HNItem {
  id: number;
  title?: string;
  url?: string;
  by?: string;
  score?: number;
  descendants?: number;
  time?: number;
  type?: string;
}

export async function fetchHackerNewsAdapter(baseUrl?: string): Promise<AdapterResult> {
  const endpoint = (baseUrl || "https://hacker-news.firebaseio.com/v0").replace(/\/+$/, "");

  const listRes = await fetch(`${endpoint}/topstories.json`, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!listRes.ok) throw new Error(`Hacker News API returned HTTP ${listRes.status}`);

  const ids = ((await listRes.json()) as number[]).slice(0, 22);
  const articles: NormalizedArticleInput[] = [];

  const settled = await Promise.allSettled(
    ids.map(async (id) => {
      const r = await fetch(`${endpoint}/item/${id}.json`, {
        headers: FETCH_HEADERS,
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
      if (!r.ok) return null;
      return (await r.json()) as HNItem;
    })
  );

  for (const result of settled) {
    if (result.status !== "fulfilled" || !result.value) continue;
    const item = result.value;
    if (item.type !== "story" || !item.title) continue;

    const url =
      sanitizeExternalUrl(item.url) || `https://news.ycombinator.com/item?id=${item.id}`;
    const publishedAt = item.time ? new Date(item.time * 1000) : new Date();

    articles.push({
      canonicalUrl: url,
      title: truncate(item.title, 280),
      summary: `Trending on Hacker News with ${item.score ?? 0} points and ${item.descendants ?? 0} comments. Open the original source for full details.`,
      content: null,
      author: item.by || null,
      imageUrl: null,
      sourceName: "Hacker News",
      publishedAt,
      tags: ["hacker-news", "community"],
    });
  }

  return { fetched: articles.length, articles };
}

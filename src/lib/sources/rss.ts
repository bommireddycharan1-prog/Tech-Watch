import { XMLParser } from "fast-xml-parser";
import { sanitizeExternalUrl, stripHtml } from "../security";
import { truncate } from "../utils";
import { FETCH_HEADERS, type AdapterResult, type NormalizedArticleInput } from "./types";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  parseTagValue: false,
});

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function textOf(node: unknown): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (node && typeof node === "object") {
    const rec = node as Record<string, unknown>;
    if (typeof rec["#text"] === "string") return rec["#text"];
    if (typeof rec.__cdata === "string") return rec.__cdata;
  }
  return "";
}

function extractAtomLink(linkNode: unknown): string | null {
  const links = asArray(linkNode);
  for (const l of links) {
    if (typeof l === "string") {
      const safe = sanitizeExternalUrl(l);
      if (safe) return safe;
    } else if (l && typeof l === "object") {
      const rec = l as Record<string, unknown>;
      const rel = String(rec["@_rel"] || "alternate");
      const href = String(rec["@_href"] || "");
      if ((rel === "alternate" || !rec["@_rel"]) && href) {
        const safe = sanitizeExternalUrl(href);
        if (safe) return safe;
      }
    }
  }
  return null;
}

export function parseFeedXml(
  xml: string,
  sourceName: string,
  maxItems = 25
): NormalizedArticleInput[] {
  const parsed = xmlParser.parse(xml) as Record<string, unknown>;
  const results: NormalizedArticleInput[] = [];

  // RSS 2.0
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const rssItems = asArray(channel?.item as Record<string, unknown>[]);

  for (const item of rssItems.slice(0, maxItems)) {
    const title = stripHtml(textOf(item.title));
    const link = sanitizeExternalUrl(textOf(item.link) || textOf(item.guid));
    if (!title || !link) continue;

    const rawDesc = textOf(item["content:encoded"]) || textOf(item.description);
    const cleaned = stripHtml(rawDesc);
    const pubDateStr = textOf(item.pubDate) || textOf(item["dc:date"]);
    const parsedDate = pubDateStr ? new Date(pubDateStr) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const rawCats = asArray(item.category).map((c) => stripHtml(textOf(c))).filter(Boolean);

    results.push({
      canonicalUrl: link,
      title: truncate(title, 280),
      summary: truncate(cleaned || title, 480),
      content: truncate(cleaned, 4000) || null,
      author: stripHtml(textOf(item["dc:creator"]) || textOf(item.author)) || null,
      imageUrl: null,
      sourceName,
      publishedAt,
      tags: rawCats.slice(0, 6),
    });
  }

  // Atom
  if (results.length === 0) {
    const feed = parsed.feed as Record<string, unknown> | undefined;
    const entries = asArray(feed?.entry as Record<string, unknown>[]);
    for (const entry of entries.slice(0, maxItems)) {
      const title = stripHtml(textOf(entry.title));
      const link = extractAtomLink(entry.link) || sanitizeExternalUrl(textOf(entry.id));
      if (!title || !link) continue;

      const rawSummary = textOf(entry.summary) || textOf(entry.content);
      const cleaned = stripHtml(rawSummary);
      const dateStr = textOf(entry.published) || textOf(entry.updated);
      const parsedDate = dateStr ? new Date(dateStr) : new Date();
      const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

      const authorObj = entry.author as Record<string, unknown> | undefined;
      const author = stripHtml(textOf(authorObj?.name)) || null;

      results.push({
        canonicalUrl: link,
        title: truncate(title, 280),
        summary: truncate(cleaned || title, 480),
        content: truncate(cleaned, 4000) || null,
        author,
        imageUrl: null,
        sourceName,
        publishedAt,
        tags: [],
      });
    }
  }

  return results;
}

export async function fetchRssAdapter(url: string, sourceName: string): Promise<AdapterResult> {
  const safeUrl = sanitizeExternalUrl(url, { blockPrivateHosts: true });
  if (!safeUrl) throw new Error(`Invalid or blocked feed URL: ${url}`);

  const res = await fetch(safeUrl, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Feed returned HTTP ${res.status}`);
  }

  const xml = await res.text();
  const articles = parseFeedXml(xml, sourceName, 25);
  return { fetched: articles.length, articles };
}

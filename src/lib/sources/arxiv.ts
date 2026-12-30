import { XMLParser } from "fast-xml-parser";
import { sanitizeExternalUrl, stripHtml } from "../security";
import { truncate } from "../utils";
import { FETCH_HEADERS, type AdapterResult, type NormalizedPaperInput } from "./types";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  parseTagValue: false,
});

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

export async function fetchArxivAdapter(baseUrl?: string): Promise<AdapterResult> {
  const endpoint = baseUrl?.includes("arxiv.org")
    ? baseUrl.split("?")[0]
    : "https://export.arxiv.org/api/query";

  const queryUrl = `${endpoint}?search_query=cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.CR&sortBy=submittedDate&sortOrder=descending&max_results=20`;

  const res = await fetch(queryUrl, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`arXiv API returned HTTP ${res.status}`);
  }

  const xml = await res.text();
  const parsed = parser.parse(xml) as { feed?: { entry?: Record<string, unknown> | Record<string, unknown>[] } };
  const entries = asArray(parsed.feed?.entry);

  const papers: NormalizedPaperInput[] = [];
  for (const entry of entries) {
    const rawId = String(entry.id || "").trim();
    const title = stripHtml(String(entry.title || "").replace(/\s+/g, " "));
    const summary = stripHtml(String(entry.summary || "").replace(/\s+/g, " "));
    const url = sanitizeExternalUrl(rawId);
    if (!url || !title) continue;

    const authors = asArray(entry.author as { name?: string } | { name?: string }[])
      .map((a) => stripHtml(String(a?.name || "")))
      .filter(Boolean)
      .slice(0, 8);

    const catNodes = asArray(entry.category as Record<string, unknown> | Record<string, unknown>[]);
    const categories = catNodes
      .map((c) => String(c?.["@_term"] || "").trim())
      .filter(Boolean);

    const linkNodes = asArray(entry.link as Record<string, unknown> | Record<string, unknown>[]);
    let pdfUrl: string | null = null;
    for (const l of linkNodes) {
      if (String(l?.["@_title"] || "") === "pdf" || String(l?.["@_type"] || "") === "application/pdf") {
        pdfUrl = sanitizeExternalUrl(String(l?.["@_href"] || ""));
      }
    }

    const publishedStr = String(entry.published || entry.updated || "");
    const d = publishedStr ? new Date(publishedStr) : new Date();

    papers.push({
      externalId: rawId.replace(/^https?:\/\/arxiv\.org\/abs\//, "arxiv:"),
      title: truncate(title, 300),
      summary: truncate(summary, 1500),
      authors,
      categories,
      primaryCat: categories[0] || null,
      url,
      pdfUrl,
      sourceName: "arXiv",
      publishedAt: Number.isNaN(d.getTime()) ? new Date() : d,
    });
  }

  return { fetched: papers.length, papers };
}

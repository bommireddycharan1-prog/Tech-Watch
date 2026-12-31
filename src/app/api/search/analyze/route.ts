import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeArticleWithFallback } from "@/lib/ai";
import { fetchArticlePageText } from "@/lib/article-fetcher";
import { jsonError, verifyOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const analyzeLiveSchema = z.object({
  title: z.string().trim().min(2).max(400),
  url: z.string().trim().url().max(1000),
  snippet: z.string().trim().max(4000).optional(),
  source: z.string().trim().max(200).optional(),
});

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const parsed = analyzeLiveSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Invalid article details for analysis", 400);
  }

  const d = parsed.data;
  const fetched = await fetchArticlePageText(d.url, 28000);
  const fullContent = fetched.length > (d.snippet?.length || 0) ? fetched : d.snippet || d.title;

  const result = await analyzeArticleWithFallback({
    title: d.title,
    summary: d.snippet || fetched.slice(0, 400) || d.title,
    content: fullContent,
    sourceName: d.source || "TinyFish Web",
    url: d.url,
    publishedAt: new Date().toISOString().slice(0, 10),
  });

  return NextResponse.json(result);
}

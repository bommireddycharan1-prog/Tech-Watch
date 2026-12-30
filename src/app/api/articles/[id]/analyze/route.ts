import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { analyzeArticleWithFallback } from "@/lib/ai";
import { jsonError, verifyOrigin } from "@/lib/security";
import { safeJsonParse } from "@/lib/utils";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { id } = await params;

  const article = await prisma.article.findUnique({
    where: { id },
    include: { analyses: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!article) return jsonError("Article not found", 404);

  const related = article.categoryId
    ? await prisma.article.findMany({
        where: { categoryId: article.categoryId, id: { not: article.id }, isDuplicateOf: null },
        orderBy: { publishedAt: "desc" },
        take: 4,
        select: { title: true },
      })
    : [];

  const result = await analyzeArticleWithFallback({
    title: article.title,
    summary: article.summary,
    content: article.content,
    sourceName: article.sourceName,
    url: article.canonicalUrl,
    publishedAt: article.publishedAt.toISOString().slice(0, 10),
    relatedTitles: related.map((r) => r.title),
  });

  const saved = await prisma.aIAnalysis.create({
    data: {
      articleId: article.id,
      method: result.method,
      provider: result.provider,
      model: result.model,
      summary: result.summary,
      keyPointsJson: JSON.stringify(result.keyPoints),
      whatChanged: result.whatChanged,
      whyItMatters: result.whyItMatters,
      whoIsAffected: result.whoIsAffected,
      whatsNext: result.whatsNext,
      glossaryJson: JSON.stringify(result.glossary),
      opportunities: result.opportunities,
      implications: result.implications,
      confidenceNote: result.confidenceNote,
    },
  });

  await prisma.article.update({
    where: { id: article.id },
    data: { aiStatus: result.method === "AI" ? "ANALYZED" : "DETERMINISTIC" },
  });

  return NextResponse.json({
    ...saved,
    keyPoints: safeJsonParse<string[]>(saved.keyPointsJson, []),
    glossary: safeJsonParse(saved.glossaryJson, []),
  });
}

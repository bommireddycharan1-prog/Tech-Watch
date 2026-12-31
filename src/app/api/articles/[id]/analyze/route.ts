import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { analyzeArticleWithFallback } from "@/lib/ai";
import { fetchArticlePageText } from "@/lib/article-fetcher";
import { jsonError, verifyOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { id } = await params;

  const article = await prisma.article.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      summary: true,
      content: true,
      sourceName: true,
      canonicalUrl: true,
      publishedAt: true,
      categoryId: true,
    },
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

  // Always fetch the FULL linked webpage live (ephemeral — NOT stored in database)
  const fetched = article.canonicalUrl
    ? await fetchArticlePageText(article.canonicalUrl, 28000)
    : "";
  const fullContent = fetched.length > (article.content?.length || 0)
    ? fetched
    : article.content || article.summary;

  const result = await analyzeArticleWithFallback({
    title: article.title,
    summary: article.summary,
    content: fullContent,
    sourceName: article.sourceName,
    url: article.canonicalUrl,
    publishedAt: article.publishedAt.toISOString().slice(0, 10),
    relatedTitles: related.map((r) => r.title),
  });

  // Return live ephemeral analysis directly without persisting to database
  return NextResponse.json(result);
}

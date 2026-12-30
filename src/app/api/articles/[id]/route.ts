import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";
import { jsonError } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      category: true,
      company: true,
      analyses: { orderBy: { createdAt: "desc" }, take: 3 },
    },
  });

  if (!article) return jsonError("Article not found", 404);

  const related = article.categoryId
    ? await prisma.article.findMany({
        where: {
          categoryId: article.categoryId,
          id: { not: article.id },
          isDuplicateOf: null,
        },
        orderBy: { publishedAt: "desc" },
        take: 4,
        select: { id: true, title: true, sourceName: true, publishedAt: true, canonicalUrl: true },
      })
    : [];

  return NextResponse.json({
    ...article,
    tags: safeJsonParse<string[]>(article.tags, []),
    entities: safeJsonParse<string[]>(article.entitiesJson, []),
    analyses: article.analyses.map((an) => ({
      ...an,
      keyPoints: safeJsonParse<string[]>(an.keyPointsJson, []),
      glossary: safeJsonParse(an.glossaryJson, []),
    })),
    related,
  });
}

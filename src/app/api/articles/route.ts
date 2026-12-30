import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("category")?.trim() || "";
    const importance = searchParams.get("importance")?.trim().toUpperCase() || "";
    const source = searchParams.get("source")?.trim() || "";
    const company = searchParams.get("company")?.trim() || "";
    const sort = searchParams.get("sort") === "importance" ? "importance" : "date";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") || 20)));

    const where: Record<string, unknown> = { isDuplicateOf: null };

    if (q) {
      where.OR = [
        { title: { contains: q } },
        { summary: { contains: q } },
        { sourceName: { contains: q } },
      ];
    }
    if (category) where.category = { slug: category };
    if (importance && ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(importance)) {
      where.importance = importance;
    }
    if (source) where.sourceName = source;
    if (company) where.company = { slug: company };

    const [total, items, categories, sources] = await Promise.all([
      prisma.article.count({ where }),
      prisma.article.findMany({
        where,
        orderBy:
          sort === "importance"
            ? [{ importanceScore: "desc" }, { publishedAt: "desc" }]
            : [{ publishedAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: { select: { slug: true, name: true, color: true } },
          company: { select: { slug: true, name: true } },
          analyses: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      }),
      prisma.category.findMany({
        orderBy: { sortOrder: "asc" },
        select: { slug: true, name: true, color: true, _count: { select: { articles: true } } },
      }),
      prisma.article.findMany({
        where: { isDuplicateOf: null },
        distinct: ["sourceName"],
        select: { sourceName: true },
        orderBy: { sourceName: "asc" },
      }),
    ]);

    return NextResponse.json({
      items: items.map((a) => ({
        ...a,
        tags: safeJsonParse<string[]>(a.tags, []),
        entities: safeJsonParse<string[]>(a.entitiesJson, []),
        latestAnalysis: a.analyses[0]
          ? {
              ...a.analyses[0],
              keyPoints: safeJsonParse<string[]>(a.analyses[0].keyPointsJson, []),
              glossary: safeJsonParse(a.analyses[0].glossaryJson, []),
            }
          : null,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      facets: {
        categories: categories.map((c) => ({
          slug: c.slug,
          name: c.name,
          color: c.color,
          count: c._count.articles,
        })),
        sources: sources.map((s) => s.sourceName),
      },
    });
  } catch (err) {
    console.error("Articles API error:", err);
    return NextResponse.json({ error: "Failed to fetch articles" }, { status: 500 });
  }
}

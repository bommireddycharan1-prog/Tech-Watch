import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("category")?.trim().toUpperCase() || "";
    const provider = searchParams.get("provider")?.trim() || "";
    const freeOnly = searchParams.get("free") === "true";
    const openSourceOnly = searchParams.get("openSource") === "true";
    const sort = searchParams.get("sort") || "recent";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(60, Math.max(1, Number(searchParams.get("limit") || 24)));

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { name: { contains: q } },
        { provider: { contains: q } },
        { description: { contains: q } },
      ];
    }
    if (category) where.category = category;
    if (provider) where.provider = provider;
    if (freeOnly) where.hasFreeTier = true;
    if (openSourceOnly) where.isOpenSource = true;

    let orderBy: Record<string, string>[] = [{ releasedAt: "desc" }];
    if (sort === "context") orderBy = [{ contextWindow: "desc" }];
    else if (sort === "price") orderBy = [{ inputPricePerM: "asc" }];
    else if (sort === "name") orderBy = [{ name: "asc" }];

    const [total, models, providers, categories, changes] = await Promise.all([
      prisma.aIModel.count({ where }),
      prisma.aIModel.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: { company: { select: { slug: true, name: true } } },
      }),
      prisma.aIModel.findMany({
        distinct: ["provider"],
        select: { provider: true },
        orderBy: { provider: "asc" },
      }),
      prisma.aIModel.groupBy({
        by: ["category"],
        _count: { id: true },
      }),
      prisma.historicalChange.findMany({
        where: { entityType: "AI_MODEL" },
        orderBy: { detectedAt: "desc" },
        take: 10,
      }),
    ]);

    return NextResponse.json({
      items: models.map((m) => ({
        ...m,
        modalities: safeJsonParse<string[]>(m.modalities, ["text"]),
        capabilities: safeJsonParse<string[]>(m.capabilities, []),
        benchmarks: safeJsonParse(m.benchmarksJson, []),
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      facets: {
        providers: providers.map((p) => p.provider),
        categories: categories.map((c) => ({ category: c.category, count: c._count.id })),
      },
      recentChanges: changes,
    });
  } catch (err) {
    console.error("AI models API error:", err);
    return NextResponse.json({ error: "Failed to load AI models" }, { status: 500 });
  }
}

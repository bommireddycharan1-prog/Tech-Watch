import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAIStatusInfo } from "@/lib/env";
import { getOrderedKeyCandidates } from "@/lib/ai/pool";
import { safeJsonParse, todayIsoDate } from "@/lib/utils";
import { maybeAutoRefreshAndCleanup } from "@/lib/retention";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Automatically run 48h retention cleanup & background live ingestion (with cooldowns)
    maybeAutoRefreshAndCleanup();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalArticles,
      newToday,
      activeSources,
      totalModels,
      totalProducts,
      trendingRepos,
      emergingTrends,
      importantAlerts,
      latestArticles,
      topRepos,
      topModels,
      topTrends,
      latestRisks,
      companies,
      categories,
      briefing,
      recentChanges,
    ] = await Promise.all([
      prisma.article.count({ where: { isDuplicateOf: null } }),
      prisma.article.count({ where: { isDuplicateOf: null, collectedAt: { gte: startOfToday } } }),
      prisma.source.count({ where: { enabled: true } }),
      prisma.aIModel.count(),
      prisma.product.count(),
      prisma.repository.count({ where: { isTrending: true } }),
      prisma.trendObservation.count(),
      prisma.riskAlert.count({ where: { severity: { in: ["HIGH", "CRITICAL"] } } }),
      prisma.article.findMany({
        where: { isDuplicateOf: null },
        orderBy: [{ collectedAt: "desc" }, { publishedAt: "desc" }],
        take: 10,
        include: {
          category: { select: { slug: true, name: true, color: true } },
          company: { select: { slug: true, name: true } },
        },
      }),
      prisma.repository.findMany({
        orderBy: [{ stars: "desc" }],
        take: 6,
      }),
      prisma.aIModel.findMany({
        orderBy: [{ releasedAt: "desc" }],
        take: 6,
      }),
      prisma.trendObservation.findMany({
        orderBy: [{ trendScore: "desc" }],
        take: 6,
      }),
      prisma.riskAlert.findMany({
        orderBy: [{ publishedAt: "desc" }],
        take: 5,
      }),
      prisma.company.findMany({
        where: { isTracked: true },
        orderBy: { name: "asc" },
        include: {
          _count: { select: { articles: true, models: true, products: true } },
        },
      }),
      prisma.category.findMany({
        orderBy: { sortOrder: "asc" },
        include: { _count: { select: { articles: true } } },
      }),
      prisma.dailyBriefing.findUnique({ where: { briefingDate: todayIsoDate() } }),
      prisma.historicalChange.findMany({
        orderBy: { detectedAt: "desc" },
        take: 5,
      }),
    ]);

    const envAi = getAIStatusInfo();
    const activeDbKeys = await getOrderedKeyCandidates(false).catch(() => []);
    const primaryKey = activeDbKeys[0];
    const aiStatus = primaryKey
      ? {
          configured: true,
          activeProvider: primaryKey.provider,
          model: primaryKey.model,
          keyCount: activeDbKeys.length,
          source: primaryKey.isEnv ? "env" : "settings",
        }
      : { ...envAi, keyCount: 0, source: "none" };

    return NextResponse.json({
      stats: {
        totalDevelopments: totalArticles,
        newToday,
        activeSources,
        aiModels: totalModels,
        productLaunches: totalProducts,
        trendingRepositories: trendingRepos,
        emergingTechnologies: emergingTrends,
        importantAlerts,
      },
      latestArticles: latestArticles.map((a) => ({
        ...a,
        tags: safeJsonParse<string[]>(a.tags, []),
        entities: safeJsonParse<string[]>(a.entitiesJson, []),
      })),
      trending: {
        repositories: topRepos,
        models: topModels,
        trends: topTrends.map((t) => ({
          ...t,
          evidence: safeJsonParse(t.evidenceJson, []),
          breakdown: safeJsonParse(t.scoreBreakdown, {}),
        })),
        companies: companies
          .sort(
            (a, b) =>
              b._count.articles + b._count.models - (a._count.articles + a._count.models)
          )
          .slice(0, 6),
      },
      categoryDistribution: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        color: c.color || "#3b82f6",
        count: c._count.articles,
      })),
      latestRisks,
      recentChanges,
      briefing: briefing
        ? {
            ...briefing,
            sections: safeJsonParse(briefing.highlightsJson, []),
          }
        : null,
      aiStatus,
    });
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json({ error: "Failed to load dashboard data" }, { status: 500 });
  }
}

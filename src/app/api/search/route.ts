import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { liveWebSearch } from "@/lib/tinyfish";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const type = searchParams.get("type")?.trim().toUpperCase() || "ALL";
  const user = await getCurrentUser();

  if (!q) {
    const recentSearches = user
      ? await prisma.searchHistory.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      : [];
    return NextResponse.json({ query: "", total: 0, results: {}, recentSearches });
  }

  const run = (k: string) => type === "ALL" || type === k;

  const [articles, models, companies, products, repositories, papers, risks] = await Promise.all([
    run("ARTICLES")
      ? prisma.article.findMany({
          where: { isDuplicateOf: null, OR: [{ title: { contains: q } }, { summary: { contains: q } }] },
          orderBy: { publishedAt: "desc" },
          take: 10,
          select: { id: true, title: true, summary: true, sourceName: true, canonicalUrl: true, publishedAt: true, importance: true },
        })
      : [],
    run("MODELS")
      ? prisma.aIModel.findMany({
          where: { OR: [{ name: { contains: q } }, { provider: { contains: q } }, { description: { contains: q } }] },
          orderBy: { releasedAt: "desc" },
          take: 10,
          select: { id: true, name: true, provider: true, category: true, contextWindow: true, hasFreeTier: true, docsUrl: true },
        })
      : [],
    run("COMPANIES")
      ? prisma.company.findMany({
          where: { OR: [{ name: { contains: q } }, { description: { contains: q } }] },
          take: 8,
          select: { slug: true, name: true, category: true, description: true, logoColor: true },
        })
      : [],
    run("PRODUCTS")
      ? prisma.product.findMany({
          where: { OR: [{ name: { contains: q } }, { description: { contains: q } }, { companyName: { contains: q } }] },
          orderBy: { launchedAt: "desc" },
          take: 8,
          select: { id: true, name: true, companyName: true, category: true, officialUrl: true, launchedAt: true },
        })
      : [],
    run("REPOSITORIES")
      ? prisma.repository.findMany({
          where: { OR: [{ fullName: { contains: q } }, { description: { contains: q } }, { language: { contains: q } }] },
          orderBy: { stars: "desc" },
          take: 10,
          select: { id: true, fullName: true, description: true, language: true, stars: true, url: true },
        })
      : [],
    run("PAPERS")
      ? prisma.researchPaper.findMany({
          where: { OR: [{ title: { contains: q } }, { summary: { contains: q } }] },
          orderBy: { publishedAt: "desc" },
          take: 8,
          select: { id: true, title: true, primaryCat: true, url: true, publishedAt: true },
        })
      : [],
    run("RISKS")
      ? prisma.riskAlert.findMany({
          where: { OR: [{ title: { contains: q } }, { description: { contains: q } }] },
          orderBy: { publishedAt: "desc" },
          take: 6,
          select: { id: true, title: true, severity: true, advisoryUrl: true, sourceName: true },
        })
      : [],
  ]);

  const total =
    articles.length + models.length + companies.length + products.length + repositories.length + papers.length + risks.length;

  if (user && q.length >= 2) {
    await prisma.searchHistory.create({
      data: { userId: user.id, query: q.slice(0, 120), category: type, resultCount: total },
    }).catch(() => {});
  }

  let liveFallback = false;
  let liveSearchProvider: string | null = null;
  let liveResults: Array<{ title: string; url: string; snippet: string; source: string }> = [];

  if (total === 0 && q.length >= 2) {
    const webSearch = await liveWebSearch(q).catch(() => ({
      provider: "none",
      results: [] as Array<{ title: string; url: string; snippet: string; source: string }>,
    }));
    if (webSearch.results.length > 0) {
      liveFallback = true;
      liveSearchProvider = webSearch.provider;
      liveResults = webSearch.results;
    }
  }

  return NextResponse.json({
    query: q,
    total,
    results: { articles, models, companies, products, repositories, papers, risks },
    liveFallback,
    liveSearchProvider,
    liveResults,
  });
}

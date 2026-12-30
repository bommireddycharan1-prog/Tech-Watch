import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const language = searchParams.get("language")?.trim() || "";
  const trendingOnly = searchParams.get("trending") === "true";
  const sort = searchParams.get("sort") || "stars";

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { fullName: { contains: q } },
      { description: { contains: q } },
      { topicsJson: { contains: q } },
    ];
  }
  if (language) where.language = language;
  if (trendingOnly) where.isTrending = true;

  let orderBy: Record<string, string>[] = [{ stars: "desc" }];
  if (sort === "growth") orderBy = [{ growthScore: "desc" }];
  else if (sort === "updated") orderBy = [{ repoUpdatedAt: "desc" }];
  else if (sort === "forks") orderBy = [{ forks: "desc" }];

  const [items, languages, advisories] = await Promise.all([
    prisma.repository.findMany({ where, orderBy, take: 60 }),
    prisma.repository.groupBy({
      by: ["language"],
      where: { language: { not: null } },
      _count: { id: true },
    }),
    prisma.riskAlert.findMany({
      where: { riskCategory: { in: ["CVE", "SECURITY_ADVISORY"] } },
      orderBy: { publishedAt: "desc" },
      take: 6,
    }),
  ]);

  return NextResponse.json({
    items: items.map((r) => ({
      ...r,
      topics: safeJsonParse<string[]>(r.topicsJson, []),
    })),
    facets: {
      languages: languages
        .filter((l) => l.language)
        .map((l) => ({ language: l.language as string, count: l._count.id }))
        .sort((a, b) => b.count - a.count),
    },
    developerAdvisories: advisories,
  });
}

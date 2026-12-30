import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const [trends, papers] = await Promise.all([
    prisma.trendObservation.findMany({
      orderBy: [{ trendScore: "desc" }],
      take: 30,
    }),
    prisma.researchPaper.findMany({
      orderBy: [{ publishedAt: "desc" }],
      take: 12,
    }),
  ]);

  return NextResponse.json({
    items: trends.map((t) => ({
      ...t,
      evidence: safeJsonParse(t.evidenceJson, []),
      breakdown: safeJsonParse(t.scoreBreakdown, { frequency: 0, diversity: 0, recency: 0, growth: 0 }),
    })),
    recentPapers: papers.map((p) => ({
      ...p,
      authors: safeJsonParse<string[]>(p.authorsJson, []),
      categories: safeJsonParse<string[]>(p.categories, []),
    })),
  });
}

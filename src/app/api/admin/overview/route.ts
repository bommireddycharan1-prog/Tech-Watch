import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getAIStatusInfo } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const [
    usersCount,
    sourcesCount,
    enabledSources,
    articlesCount,
    duplicateCount,
    modelsCount,
    reposCount,
    papersCount,
    risksCount,
    recentRuns,
    failedRuns,
    auditLogs,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.source.count(),
    prisma.source.count({ where: { enabled: true } }),
    prisma.article.count({ where: { isDuplicateOf: null } }),
    prisma.article.count({ where: { isDuplicateOf: { not: null } } }),
    prisma.aIModel.count(),
    prisma.repository.count(),
    prisma.researchPaper.count(),
    prisma.riskAlert.count(),
    prisma.sourceRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 25,
      include: { source: { select: { name: true, type: true } } },
    }),
    prisma.sourceRun.count({ where: { status: "FAILED" } }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { user: { select: { email: true, name: true } } },
    }),
  ]);

  return NextResponse.json({
    stats: {
      users: usersCount,
      sources: sourcesCount,
      enabledSources,
      articles: articlesCount,
      duplicatesCaught: duplicateCount,
      models: modelsCount,
      repositories: reposCount,
      papers: papersCount,
      risks: risksCount,
      failedRuns,
    },
    aiStatus: getAIStatusInfo(),
    recentRuns,
    auditLogs,
  });
}

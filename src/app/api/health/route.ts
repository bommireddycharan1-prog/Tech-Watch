import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAIStatusInfo } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [articlesCount, sourcesCount, activeSources] = await Promise.all([
      prisma.article.count(),
      prisma.source.count(),
      prisma.source.count({ where: { enabled: true } }),
    ]);

    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      database: "connected",
      counts: { articles: articlesCount, sources: sourcesCount, activeSources },
      ai: getAIStatusInfo(),
    });
  } catch {
    return NextResponse.json(
      { status: "error", database: "disconnected", timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}

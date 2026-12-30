import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const entityType = searchParams.get("entityType")?.trim().toUpperCase() || "";
  const changeType = searchParams.get("changeType")?.trim().toUpperCase() || "";

  const where: Record<string, unknown> = {};
  if (entityType) where.entityType = entityType;
  if (changeType) where.changeType = changeType;

  const [items, summary] = await Promise.all([
    prisma.historicalChange.findMany({
      where,
      orderBy: { detectedAt: "desc" },
      take: 100,
    }),
    prisma.historicalChange.groupBy({
      by: ["changeType"],
      _count: { id: true },
    }),
  ]);

  return NextResponse.json({
    items,
    summary: summary.map((s) => ({ changeType: s.changeType, count: s._count.id })),
  });
}

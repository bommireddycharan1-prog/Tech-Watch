import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const severity = searchParams.get("severity")?.trim().toUpperCase() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const q = searchParams.get("q")?.trim() || "";

  const where: Record<string, unknown> = {};
  if (severity && ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(severity)) {
    where.severity = severity;
  }
  if (category) where.riskCategory = category;
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { description: { contains: q } },
      { affectedProducts: { contains: q } },
    ];
  }

  const [items, bySeverity] = await Promise.all([
    prisma.riskAlert.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      take: 80,
    }),
    prisma.riskAlert.groupBy({
      by: ["severity"],
      _count: { id: true },
    }),
  ]);

  return NextResponse.json({
    items: items.map((r) => ({
      ...r,
      affectedProducts: safeJsonParse<string[]>(r.affectedProducts, []),
    })),
    severityCounts: bySeverity.map((s) => ({ severity: s.severity, count: s._count.id })),
    disclaimer:
      "Absence of collected advisories does not imply a system is secure. Always consult official vendor security bulletins and NVD.",
  });
}

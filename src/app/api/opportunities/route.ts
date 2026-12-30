import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await prisma.opportunity.findMany({
    orderBy: { updatedAt: "desc" },
    take: 40,
  });

  return NextResponse.json({
    items: items.map((o) => ({
      ...o,
      supportingEvidence: safeJsonParse(o.supportingEvidence, []),
      suggestedSteps: safeJsonParse<string[]>(o.suggestedSteps, []),
    })),
    disclaimer:
      "All items below are signal- or AI-generated hypotheses based on collected activity — not validated business opportunities.",
  });
}

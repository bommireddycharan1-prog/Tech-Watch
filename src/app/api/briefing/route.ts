import { NextResponse } from "next/server";
import { generateDailyBriefing } from "@/lib/pipeline/intelligence";
import { prisma } from "@/lib/db";
import { safeJsonParse, todayIsoDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    let briefing = await prisma.dailyBriefing.findUnique({
      where: { briefingDate: todayIsoDate() },
    });
    if (!briefing) {
      briefing = await generateDailyBriefing();
    }
    return NextResponse.json({
      ...briefing,
      sections: safeJsonParse(briefing.highlightsJson, []),
    });
  } catch {
    return NextResponse.json({ error: "Failed to load briefing" }, { status: 500 });
  }
}

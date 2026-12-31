import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAIRouting, getOrderedKeyCandidates } from "@/lib/ai/pool";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ enabled: false });
  }

  try {
    const routing = await getAIRouting();
    const pinnedId = routing.assistant;
    const candidates = await getOrderedKeyCandidates(false);
    const chosen = pinnedId
      ? candidates.find((c) => c.id === pinnedId)
      : candidates[0];

    if (!chosen || chosen.provider !== "gemini") {
      return NextResponse.json({ enabled: false });
    }

    const isLiveModel = /-live\b|live-/i.test(chosen.model);
    if (!isLiveModel) {
      return NextResponse.json({ enabled: false });
    }

    return NextResponse.json({
      enabled: true,
      model: chosen.model,
      label: chosen.label,
      apiKey: chosen.apiKey,
      wsUrl:
        "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent",
    });
  } catch {
    return NextResponse.json({ enabled: false });
  }
}

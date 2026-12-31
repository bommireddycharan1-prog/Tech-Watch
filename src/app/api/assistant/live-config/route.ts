import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAIRouting, getOrderedKeyCandidates } from "@/lib/ai/pool";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "ADMIN";

  try {
    const routing = await getAIRouting();
    const pinnedId = routing.assistant;
    const candidates = await getOrderedKeyCandidates(false);
    const chosen = pinnedId
      ? candidates.find((c) => c.id === pinnedId)
      : candidates[0];

    if (!chosen) {
      return NextResponse.json({
        enabled: false,
        provider: "local",
        model: "fallback",
        label: "Local Fallback",
      });
    }

    const isLiveModel = chosen.provider === "gemini" && /-live\b|live-/i.test(chosen.model);

    // Only expose WebSocket credentials to authenticated ADMIN users when Live WS is enabled
    if (isAdmin && isLiveModel) {
      return NextResponse.json({
        enabled: true,
        provider: chosen.provider,
        model: chosen.model,
        label: chosen.label,
        apiKey: chosen.apiKey,
        wsUrl:
          "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent",
      });
    }

    return NextResponse.json({
      enabled: false,
      provider: chosen.provider,
      model: chosen.model,
      label: chosen.label,
    });
  } catch {
    return NextResponse.json({
      enabled: false,
      provider: "local",
      model: "fallback",
      label: "Local Fallback",
    });
  }
}

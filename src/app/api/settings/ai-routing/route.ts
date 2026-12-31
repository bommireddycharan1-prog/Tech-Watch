import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { saveAIRouting } from "@/lib/ai/pool";
import { jsonError, verifyOrigin } from "@/lib/security";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const routingSchema = z.object({
  assistant: z.string().max(120).optional(),
  article_analysis: z.string().max(120).optional(),
  research: z.string().max(120).optional(),
});

export async function PUT(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAdmin();
  if (error) return error;

  const parsed = routingSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Invalid routing configuration", 400);
  }

  const saved = await saveAIRouting(parsed.data);

  await writeAuditLog({
    userId: user.id,
    action: "AI_ROUTING_UPDATED",
    resource: "AIKeyConfig",
    details: saved,
  });

  return NextResponse.json({ routing: saved });
}

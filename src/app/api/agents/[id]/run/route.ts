import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { executeResearchTask } from "@/lib/pipeline/agent-runner";
import { jsonError, verifyOrigin } from "@/lib/security";
import { safeJsonParse } from "@/lib/utils";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const task = await prisma.researchTask.findFirst({ where: { id, userId: user.id } });
  if (!task) return jsonError("Research task not found", 404);

  const execution = await executeResearchTask(task.id);
  return NextResponse.json({
    ...execution,
    findings: safeJsonParse(execution.findingsJson, []),
  });
}

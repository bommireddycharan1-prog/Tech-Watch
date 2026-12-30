import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { runAllSourcesIngestion, runSingleSourceIngestion } from "@/lib/pipeline/ingest";
import { getEnv } from "@/lib/env";
import { jsonError, verifyOrigin } from "@/lib/security";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);

  const env = getEnv();
  const cronHeader = req.headers.get("x-cron-secret");
  const isValidCron =
    Boolean(cronHeader) &&
    Boolean(env.CRON_SECRET) &&
    !env.CRON_SECRET!.startsWith("replace-with-") &&
    cronHeader === env.CRON_SECRET;

  let actorUserId: string | null = null;
  if (!isValidCron) {
    const { user, error } = await requireAdmin();
    if (error) return error;
    actorUserId = user.id;
  }

  const body = (await req.json().catch(() => ({}))) as { sourceId?: string };

  if (body.sourceId) {
    const summary = await runSingleSourceIngestion(body.sourceId);
    await writeAuditLog({
      userId: actorUserId,
      action: "INGEST_SINGLE_SOURCE",
      resource: "Source",
      resourceId: body.sourceId,
      details: summary as unknown as Record<string, unknown>,
    });
    return NextResponse.json(summary);
  }

  const outcome = await runAllSourcesIngestion();
  await writeAuditLog({
    userId: actorUserId,
    action: "INGEST_ALL_SOURCES",
    resource: "Source",
    details: outcome.totals,
  });
  return NextResponse.json(outcome);
}

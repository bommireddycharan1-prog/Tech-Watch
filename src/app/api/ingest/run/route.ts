import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { runAllSourcesIngestion, runSingleSourceIngestion } from "@/lib/pipeline/ingest";
import { cleanupExpiredRecords } from "@/lib/retention";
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

  // For automated cron callers (e.g. cron-job.org with a 30s timeout), respond immediately
  // and run ingestion + 48h cleanup in the background so cron never times out.
  if (isValidCron) {
    runAllSourcesIngestion()
      .then(() => cleanupExpiredRecords(48))
      .catch(() => {});
    return NextResponse.json({ ok: true, status: "started" }, { status: 202 });
  }

  const outcome = await runAllSourcesIngestion();
  const cleanup = await cleanupExpiredRecords(48).catch(() => null);
  await writeAuditLog({
    userId: actorUserId,
    action: "INGEST_ALL_SOURCES",
    resource: "Source",
    details: { ...outcome.totals, cleanup },
  });
  return NextResponse.json(outcome);
}

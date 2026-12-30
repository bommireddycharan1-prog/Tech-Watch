import { prisma } from "./db";
import { logger } from "./logger";

export async function writeAuditLog(params: {
  userId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  details?: string | Record<string, unknown>;
  ipAddress?: string | null;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        resource: params.resource,
        resourceId: params.resourceId ?? null,
        details:
          typeof params.details === "string"
            ? params.details.slice(0, 1000)
            : params.details
              ? JSON.stringify(params.details).slice(0, 1000)
              : null,
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    logger.warn("Failed to write audit log", {
      action: params.action,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

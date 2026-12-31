import { prisma } from "./db";
import { logger } from "./logger";
import { runAllSourcesIngestion } from "./pipeline/ingest";

const CLEANUP_COOLDOWN_MS = 30 * 60 * 1000; // 30 min
const INGEST_COOLDOWN_MS = 60 * 60 * 1000; // 60 min

let lastCleanupAt = 0;
let lastAutoIngestAt = 0;
let autoIngestRunning = false;

export interface CleanupSummary {
  deletedArticles: number;
  deletedAnalyses: number;
  deletedRuns: number;
  savedArticlesKept: number;
}

/**
 * Permanently removes expired non-saved news (> retentionHours, default 48h)
 * while keeping EVERY bookmarked/saved article until the user unsaves it.
 */
export async function cleanupExpiredRecords(retentionHours = 48): Promise<CleanupSummary> {
  const cutoff = new Date(Date.now() - retentionHours * 60 * 60 * 1000);
  const logCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // 1. Collect all article IDs currently saved/bookmarked by ANY user
  const savedBookmarks = await prisma.bookmark.findMany({
    where: { entityType: "ARTICLE" },
    select: { entityId: true },
  });
  const savedIds = Array.from(new Set(savedBookmarks.map((b) => b.entityId)));

  // 2. Delete all non-saved AIAnalysis rows older than retentionHours
  const delAnalyses = await prisma.aIAnalysis.deleteMany({
    where: {
      createdAt: { lt: cutoff },
      ...(savedIds.length > 0 ? { articleId: { notIn: savedIds } } : {}),
    },
  });

  // 3. Delete all non-saved Articles older than retentionHours
  const delArticles = await prisma.article.deleteMany({
    where: {
      collectedAt: { lt: cutoff },
      publishedAt: { lt: cutoff },
      ...(savedIds.length > 0 ? { id: { notIn: savedIds } } : {}),
    },
  });

  // 4. Delete notifications older than 48 hours AND keep only the 20 most recent per user
  await prisma.notification.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  const notifUsers = await prisma.notification.findMany({
    distinct: ["userId"],
    select: { userId: true },
  });
  for (const { userId } of notifUsers) {
    const extra = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: 20,
      select: { id: true },
    });
    if (extra.length > 0) {
      await prisma.notification.deleteMany({
        where: { id: { in: extra.map((e) => e.id) } },
      });
    }
  }

  // 5. Trim old SourceRun logs (> 7 days) so DB storage stays lean
  const delRuns = await prisma.sourceRun.deleteMany({
    where: { startedAt: { lt: logCutoff } },
  });

  const summary: CleanupSummary = {
    deletedArticles: delArticles.count,
    deletedAnalyses: delAnalyses.count,
    deletedRuns: delRuns.count,
    savedArticlesKept: savedIds.length,
  };

  if (delArticles.count > 0 || delAnalyses.count > 0 || delRuns.count > 0) {
    logger.info("48h retention cleanup complete", { ...summary });
  }

  return summary;
}

/**
 * When a user unsaves an article, immediately purge it from the database
 * if no other user has it saved AND it is older than retentionHours (48h).
 */
export async function deleteArticleIfUnsavedAndExpired(
  articleId: string,
  retentionHours = 48
): Promise<boolean> {
  if (!articleId) return false;

  const remainingSaves = await prisma.bookmark.count({
    where: { entityType: "ARTICLE", entityId: articleId },
  });
  if (remainingSaves > 0) return false;

  const article = await prisma.article.findUnique({
    where: { id: articleId },
    select: { id: true, collectedAt: true, publishedAt: true },
  });
  if (!article) return false;

  const cutoff = new Date(Date.now() - retentionHours * 60 * 60 * 1000);
  if (article.collectedAt < cutoff && article.publishedAt < cutoff) {
    await prisma.article.delete({ where: { id: article.id } }).catch(() => {});
    return true;
  }

  return false;
}

/**
 * Non-blocking background auto-cleanup (30m cooldown) & auto-ingestion (60m cooldown)
 * triggered automatically whenever the dashboard loads — no manual click needed.
 */
export function maybeAutoRefreshAndCleanup(): void {
  const now = Date.now();

  if (now - lastCleanupAt >= CLEANUP_COOLDOWN_MS) {
    lastCleanupAt = now;
    cleanupExpiredRecords(48).catch((err) => {
      logger.warn("Auto retention cleanup failed", {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }

  if (!autoIngestRunning && now - lastAutoIngestAt >= INGEST_COOLDOWN_MS) {
    autoIngestRunning = true;
    lastAutoIngestAt = now;
    runAllSourcesIngestion()
      .then(() => cleanupExpiredRecords(48))
      .catch((err) => {
        logger.warn("Auto dashboard ingestion failed", {
          error: err instanceof Error ? err.message : String(err),
        });
      })
      .finally(() => {
        autoIngestRunning = false;
      });
  }
}

import { prisma } from "../lib/db";
import { logger } from "../lib/logger";
import { runAllSourcesIngestion } from "../lib/pipeline/ingest";

async function main() {
  logger.info("Starting single-pass TECH WATCH ingestion cycle...");
  const result = await runAllSourcesIngestion();
  logger.info("Ingestion cycle completed", { totals: result.totals });

  for (const r of result.results) {
    const icon = r.status === "SUCCESS" ? "OK" : r.status;
    console.log(
      `  [${icon}] ${r.sourceName}: fetched=${r.fetched}, created=${r.created}, updated=${r.updated}, dup=${r.duplicates}, ${r.durationMs}ms${r.error ? ` | err=${r.error}` : ""}`
    );
  }
}

main()
  .catch((err) => {
    logger.error("Ingestion failed", { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

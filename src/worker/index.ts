import { getEnv } from "../lib/env";
import { logger } from "../lib/logger";
import { runAllSourcesIngestion } from "../lib/pipeline/ingest";
import { runDueResearchTasks } from "../lib/pipeline/agent-runner";

const env = getEnv();
const intervalMs = Math.max(5, env.WORKER_INTERVAL_MINUTES) * 60_000;
let isRunning = false;

async function tick() {
  if (isRunning) {
    logger.warn("Skipping worker tick: previous cycle still running");
    return;
  }
  isRunning = true;
  try {
    logger.info("Worker tick started");
    const ingest = await runAllSourcesIngestion();
    const agentsRun = await runDueResearchTasks();
    logger.info("Worker tick finished", { totals: ingest.totals, agentsRun });
  } catch (err) {
    logger.error("Worker tick error", { error: err instanceof Error ? err.message : String(err) });
  } finally {
    isRunning = false;
  }
}

logger.info("TECH WATCH background worker started", { intervalMinutes: env.WORKER_INTERVAL_MINUTES });
tick();
const timer = setInterval(tick, intervalMs);

const shutdown = () => {
  logger.info("TECH WATCH background worker shutting down...");
  clearInterval(timer);
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

import { prisma } from "../db";
import { sanitizeErrorMessage } from "../security";
import { safeJsonParse } from "../utils";

export interface AgentFinding {
  type: "ARTICLE" | "MODEL" | "REPOSITORY" | "PAPER" | "RISK" | "CHANGE";
  title: string;
  url: string | null;
  source: string;
  date: string;
  snippet: string;
}

export function extractKeywordsFromObjective(objective: string): string[] {
  const stopWords = new Set([
    "the", "and", "for", "that", "this", "with", "from", "all", "new", "whenever",
    "alert", "monitor", "track", "prepare", "weekly", "daily", "changes", "change",
    "into", "about", "what", "when", "which", "their", "have", "will", "should",
    "create", "find", "list", "show", "give", "using", "across", "provider", "users",
  ]);

  const tokens = objective
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  return Array.from(new Set(tokens)).slice(0, 12);
}

export async function executeResearchTask(taskId: string) {
  const task = await prisma.researchTask.findUnique({ where: { id: taskId } });
  if (!task) throw new Error("Research task not found");

  const startedAt = Date.now();
  const explicitKeywords = safeJsonParse<string[]>(task.keywordsJson, []);
  const keywords =
    explicitKeywords.length > 0
      ? explicitKeywords.map((k) => k.toLowerCase())
      : extractKeywordsFromObjective(task.objective);

  const findings: AgentFinding[] = [];

  try {
    if (keywords.length > 0) {
      const [articles, models, repos, papers, risks, changes] = await Promise.all([
        prisma.article.findMany({
          where: { isDuplicateOf: null },
          orderBy: { publishedAt: "desc" },
          take: 150,
          select: { title: true, summary: true, canonicalUrl: true, sourceName: true, publishedAt: true },
        }),
        prisma.aIModel.findMany({
          orderBy: { releasedAt: "desc" },
          take: 120,
          select: { name: true, provider: true, description: true, category: true, hasFreeTier: true, docsUrl: true, releasedAt: true },
        }),
        prisma.repository.findMany({
          orderBy: { repoUpdatedAt: "desc" },
          take: 80,
          select: { fullName: true, description: true, language: true, stars: true, url: true, repoUpdatedAt: true },
        }),
        prisma.researchPaper.findMany({
          orderBy: { publishedAt: "desc" },
          take: 60,
          select: { title: true, summary: true, url: true, sourceName: true, publishedAt: true },
        }),
        prisma.riskAlert.findMany({
          orderBy: { publishedAt: "desc" },
          take: 40,
          select: { title: true, description: true, severity: true, advisoryUrl: true, sourceName: true, publishedAt: true },
        }),
        prisma.historicalChange.findMany({
          orderBy: { detectedAt: "desc" },
          take: 40,
          select: { entityName: true, field: true, previousValue: true, newValue: true, sourceUrl: true, detectedAt: true },
        }),
      ]);

      const matchesAny = (text: string) => {
        const lower = text.toLowerCase();
        return keywords.some((kw) => lower.includes(kw));
      };

      for (const a of articles) {
        if (matchesAny(`${a.title} ${a.summary}`)) {
          findings.push({
            type: "ARTICLE",
            title: a.title,
            url: a.canonicalUrl,
            source: a.sourceName,
            date: a.publishedAt.toISOString().slice(0, 10),
            snippet: a.summary.slice(0, 220),
          });
        }
      }

      for (const m of models) {
        if (matchesAny(`${m.name} ${m.provider} ${m.category} ${m.description || ""} ${m.hasFreeTier ? "free" : ""}`)) {
          findings.push({
            type: "MODEL",
            title: m.name,
            url: m.docsUrl,
            source: `${m.provider}${m.hasFreeTier ? " (Free Tier)" : ""}`,
            date: (m.releasedAt || new Date()).toISOString().slice(0, 10),
            snippet: (m.description || `${m.category} model by ${m.provider}`).slice(0, 220),
          });
        }
      }

      for (const r of repos) {
        if (matchesAny(`${r.fullName} ${r.description || ""} ${r.language || ""}`)) {
          findings.push({
            type: "REPOSITORY",
            title: r.fullName,
            url: r.url,
            source: `GitHub (${r.stars.toLocaleString()} stars)`,
            date: r.repoUpdatedAt.toISOString().slice(0, 10),
            snippet: (r.description || "No description provided.").slice(0, 220),
          });
        }
      }

      for (const p of papers) {
        if (matchesAny(`${p.title} ${p.summary}`)) {
          findings.push({
            type: "PAPER",
            title: p.title,
            url: p.url,
            source: p.sourceName,
            date: p.publishedAt.toISOString().slice(0, 10),
            snippet: p.summary.slice(0, 220),
          });
        }
      }

      for (const rk of risks) {
        if (matchesAny(`${rk.title} ${rk.description}`)) {
          findings.push({
            type: "RISK",
            title: rk.title,
            url: rk.advisoryUrl,
            source: `${rk.sourceName} (${rk.severity})`,
            date: rk.publishedAt.toISOString().slice(0, 10),
            snippet: rk.description.slice(0, 220),
          });
        }
      }

      for (const ch of changes) {
        if (matchesAny(`${ch.entityName} ${ch.field}`)) {
          findings.push({
            type: "CHANGE",
            title: `${ch.entityName}: ${ch.field} changed`,
            url: ch.sourceUrl,
            source: "Evolution Tracker",
            date: ch.detectedAt.toISOString().slice(0, 10),
            snippet: `From ${ch.previousValue ?? "N/A"} to ${ch.newValue ?? "N/A"}`,
          });
        }
      }
    }

    const topFindings = findings.slice(0, 25);
    const status = topFindings.length > 0 ? "SUCCESS" : "NO_MATCHES";
    const summary =
      topFindings.length > 0
        ? `Matched ${topFindings.length} collected record(s) using keywords: ${keywords.join(", ")}.`
        : `No collected records matched keywords (${keywords.join(", ")}) in the current run.`;

    const execution = await prisma.researchExecution.create({
      data: {
        taskId: task.id,
        status,
        matchesCount: topFindings.length,
        summary,
        findingsJson: JSON.stringify(topFindings),
        durationMs: Date.now() - startedAt,
        finishedAt: new Date(),
      },
    });

    await prisma.researchTask.update({
      where: { id: task.id },
      data: { lastRunAt: new Date(), lastResultCount: topFindings.length },
    });

    if (task.notifyOnMatch && topFindings.length > 0) {
      const dayKey = new Date().toISOString().slice(0, 10);
      await prisma.notification.upsert({
        where: { dedupeKey: `${task.userId}:agent:${task.id}:${dayKey}:${topFindings.length}` },
        update: {},
        create: {
          userId: task.userId,
          type: "RESEARCH_RESULT",
          title: `Research Agent: ${task.title}`,
          message: summary,
          linkUrl: "/agents",
          severity: "INFO",
          dedupeKey: `${task.userId}:agent:${task.id}:${dayKey}:${topFindings.length}`,
        },
      });
    }

    return execution;
  } catch (err) {
    const errorMessage = sanitizeErrorMessage(err);
    return prisma.researchExecution.create({
      data: {
        taskId: task.id,
        status: "FAILED",
        matchesCount: 0,
        summary: "Task execution failed.",
        errorMessage,
        durationMs: Date.now() - startedAt,
        finishedAt: new Date(),
      },
    });
  }
}

export async function runDueResearchTasks() {
  const activeTasks = await prisma.researchTask.findMany({ where: { status: "ACTIVE" } });
  const now = Date.now();
  let executed = 0;

  for (const task of activeTasks) {
    const lastMs = task.lastRunAt ? task.lastRunAt.getTime() : 0;
    if (now - lastMs >= task.frequencyMinutes * 60_000) {
      await executeResearchTask(task.id);
      executed++;
    }
  }

  return executed;
}

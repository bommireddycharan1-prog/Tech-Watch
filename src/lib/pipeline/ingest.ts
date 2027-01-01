import { prisma } from "../db";
import { logger } from "../logger";
import { sanitizeErrorMessage } from "../security";
import { slugify } from "../utils";
import { runSourceAdapter } from "../sources/registry";
import { canonicalizeUrl, computeContentHash, isNearDuplicate } from "./normalize";
import { computeImportance, inferCategorySlug } from "./categorize";
import { extractEntities, matchCompanySlug } from "./extract-entities";
import { detectModelChanges, detectRepoChanges } from "./change-detect";
import { sendPushToUser } from "../push";
import {
  generateDailyBriefing,
  rebuildKnowledgeGraph,
  recomputeTrendsAndOpportunities,
} from "./intelligence";

export interface SourceRunSummary {
  sourceId: string;
  sourceName: string;
  status: string;
  fetched: number;
  created: number;
  updated: number;
  duplicates: number;
  durationMs: number;
  error?: string;
}

const activeRuns = new Set<string>();

async function notifyUsersOfEvent(params: {
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  severity?: "INFO" | "WARNING" | "CRITICAL";
  dedupeKey: string;
}) {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, preferences: { select: { inAppNotifications: true } } },
    take: 200,
  });

  for (const user of users) {
    if (user.preferences && !user.preferences.inAppNotifications) continue;
    try {
      await prisma.notification.upsert({
        where: { dedupeKey: `${user.id}:${params.dedupeKey}` },
        update: {},
        create: {
          userId: user.id,
          type: params.type,
          title: params.title.slice(0, 180),
          message: params.message.slice(0, 400),
          linkUrl: params.linkUrl ?? null,
          severity: params.severity ?? "INFO",
          dedupeKey: `${user.id}:${params.dedupeKey}`,
        },
      });
      await sendPushToUser(user.id, {
        title: params.title,
        body: params.message,
        url: params.linkUrl || "/notifications",
        tag: params.dedupeKey,
      }).catch(() => {});
    } catch {
      // Ignore duplicate notification race
    }
  }
}

export async function runSingleSourceIngestion(sourceId: string): Promise<SourceRunSummary> {
  if (activeRuns.has(sourceId)) {
    return {
      sourceId,
      sourceName: sourceId,
      status: "SKIPPED",
      fetched: 0,
      created: 0,
      updated: 0,
      duplicates: 0,
      durationMs: 0,
      error: "Collection already running for this source",
    };
  }

  const source = await prisma.source.findUnique({ where: { id: sourceId } });
  if (!source) {
    throw new Error(`Source not found: ${sourceId}`);
  }

  activeRuns.add(sourceId);
  const startedAt = Date.now();

  const runRecord = await prisma.sourceRun.create({
    data: { sourceId: source.id, status: "RUNNING" },
  });

  let fetched = 0;
  let created = 0;
  let updated = 0;
  let duplicates = 0;

  try {
    const [categories, companies] = await Promise.all([
      prisma.category.findMany({ select: { id: true, slug: true } }),
      prisma.company.findMany({ select: { id: true, slug: true, name: true } }),
    ]);

    const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const companyBySlug = new Map(companies.map((c) => [c.slug, c.id]));
    const companyByLowerName = new Map(companies.map((c) => [c.name.toLowerCase(), c.id]));

    const result = await runSourceAdapter({
      type: source.type,
      url: source.url,
      name: source.name,
    });
    fetched = result.fetched;

    // 1. Articles (RSS / Atom / HN)
    if (result.articles && result.articles.length > 0) {
      const recentTitles = await prisma.article.findMany({
        orderBy: { collectedAt: "desc" },
        take: 150,
        select: { id: true, title: true },
      });

      for (const item of result.articles) {
        const canonical = canonicalizeUrl(item.canonicalUrl);
        const contentHash = computeContentHash(item.title, canonical);

        const existingByUrl = await prisma.article.findUnique({
          where: { canonicalUrl: canonical },
          select: { id: true },
        });
        if (existingByUrl) {
          duplicates++;
          continue;
        }

        const existingByHash = await prisma.article.findFirst({
          where: { contentHash },
          select: { id: true },
        });

        let duplicateOfId: string | null = existingByHash?.id ?? null;
        if (!duplicateOfId) {
          const near = recentTitles.find((t) => isNearDuplicate(t.title, item.title));
          if (near) duplicateOfId = near.id;
        }

        const combined = `${item.title} ${item.summary}`;
        const inferredCatSlug = inferCategorySlug(combined);
        const categoryId =
          categoryBySlug.get(inferredCatSlug) ?? source.categoryId ?? null;
        const companySlug = matchCompanySlug(combined);
        const companyId = companySlug ? companyBySlug.get(companySlug) ?? null : null;
        const entities = extractEntities(combined);
        const importance = computeImportance(combined, source.isOfficial);

        // Guard TiDB MySQL VARCHAR limits (canonicalUrl/title <= 512, author/sourceName <= 191)
        const safeCanonical = canonical.trim();
        if (safeCanonical.length > 500) {
          duplicates++;
          continue;
        }
        const safeTitle = item.title.trim().slice(0, 480);
        const safeAuthor = item.author ? item.author.trim().slice(0, 180) : null;
        const safeSourceName = item.sourceName.trim().slice(0, 180);
        const safePublishedAt =
          item.publishedAt instanceof Date && !Number.isNaN(item.publishedAt.getTime())
            ? item.publishedAt
            : new Date();

        const saved = await prisma.article.create({
          data: {
            canonicalUrl: safeCanonical,
            contentHash: contentHash.slice(0, 180),
            title: safeTitle,
            summary: item.summary,
            content: item.content ?? null,
            author: safeAuthor,
            imageUrl: item.imageUrl ?? null,
            categoryId,
            sourceId: source.id,
            sourceName: safeSourceName,
            companyId,
            importance: importance.level,
            importanceScore: importance.score,
            tags: JSON.stringify(item.tags || []),
            entitiesJson: JSON.stringify(entities),
            aiStatus: "PENDING",
            isDuplicateOf: duplicateOfId,
            publishedAt: safePublishedAt,
          },
        });

        if (duplicateOfId) {
          duplicates++;
        } else {
          created++;
          recentTitles.unshift({ id: saved.id, title: saved.title });

          // Notify every user immediately (in-app Alert Centre + mobile Web Push)
          // with a crisp 2-line "What / Why" summary for every brand-new article.
          const whatLine = (
            /trending on hacker news/i.test(item.summary) || item.summary.trim().length < 25
              ? item.title
              : item.summary
          )
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 170);
          const whyLine =
            importance.level === "CRITICAL"
              ? "Major urgent update — may impact security, outages, or critical tools."
              : /\b(down|outage|breach|hack|leak|cve|vulnerab)/i.test(item.title)
                ? "Service issue or security risk worth checking right away."
                : /\b(launch|release|announc|new model|update|pricing|free)/i.test(item.title)
                  ? "New product, model, or pricing change you may want to track."
                  : entities.length > 0
                    ? `Involves ${entities.slice(0, 3).join(", ")} — relevant to your AI & tech feed.`
                    : `Fresh story from ${item.sourceName}.`;

          await notifyUsersOfEvent({
            type: "NEWS",
            title: item.title,
            message: `What: ${whatLine}\nWhy: ${whyLine}`,
            linkUrl: `/news?q=${encodeURIComponent(item.title.slice(0, 48))}`,
            severity: importance.level === "CRITICAL" ? "CRITICAL" : importance.level === "HIGH" ? "WARNING" : "INFO",
            dedupeKey: `article:${contentHash}`,
          });

          // Also create a Product record if clearly an official launch announcement
          if (
            /\b(launches?|introduc(?:es?|ing)|unveils?|releases?)\b/i.test(item.title) &&
            companyId
          ) {
            const pSlug = slugify(item.title.slice(0, 80));
            const existingProd = await prisma.product.findUnique({ where: { slug: pSlug } });
            if (!existingProd && pSlug.length > 4) {
              const comp = companies.find((c) => c.id === companyId);
              await prisma.product.create({
                data: {
                  slug: pSlug,
                  name: item.title.slice(0, 120),
                  description: item.summary.slice(0, 600),
                  companyName: comp?.name || source.name,
                  companyId,
                  category: combined.toLowerCase().includes("api")
                    ? "API"
                    : combined.toLowerCase().includes("developer") || combined.toLowerCase().includes("sdk")
                      ? "DEV_TOOL"
                      : combined.toLowerCase().includes("cloud")
                        ? "CLOUD"
                        : "AI_APP",
                  officialUrl: canonical,
                  announcementUrl: canonical,
                  pricingModel: "UNKNOWN",
                  sourceName: source.name,
                  launchedAt: item.publishedAt,
                },
              });
            }
          }
        }
      }
    }

    // 2. AI Models (OpenRouter Public Catalog)
    if (result.models && result.models.length > 0) {
      for (const m of result.models) {
        const slug = slugify(m.externalId.replace(/^openrouter:/, ""));
        const existing = await prisma.aIModel.findUnique({ where: { externalId: m.externalId } });
        const companyId =
          companyByLowerName.get(m.provider.toLowerCase()) ??
          companyBySlug.get(slugify(m.provider)) ??
          null;

        if (!existing) {
          await prisma.aIModel.create({
            data: {
              externalId: m.externalId,
              slug,
              name: m.name,
              provider: m.provider,
              companyId,
              category: m.category,
              version: m.version ?? null,
              description: m.description ?? null,
              contextWindow: m.contextWindow ?? null,
              inputPricePerM: m.inputPricePerM ?? null,
              outputPricePerM: m.outputPricePerM ?? null,
              hasFreeTier: m.hasFreeTier,
              apiAvailable: m.apiAvailable,
              isOpenSource: m.isOpenSource,
              license: m.license ?? null,
              modalities: JSON.stringify(m.modalities),
              capabilities: JSON.stringify(m.capabilities),
              pricingVerified: m.pricingVerified,
              docsUrl: m.docsUrl ?? null,
              announcementUrl: m.announcementUrl ?? null,
              sourceName: m.sourceName,
              releasedAt: m.releasedAt ?? null,
            },
          });
          created++;
        } else {
          const changes = detectModelChanges(existing, m);
          for (const ch of changes) {
            await prisma.historicalChange.upsert({
              where: { changeHash: ch.changeHash },
              update: {},
              create: ch,
            });
            if (ch.changeType === "PRICE_CHANGE" || ch.changeType === "QUOTA_CHANGE") {
              await notifyUsersOfEvent({
                type: ch.changeType,
                title: `${ch.entityName}: ${ch.field} changed`,
                message: `Changed from ${ch.previousValue ?? "N/A"} to ${ch.newValue ?? "N/A"}.`,
                linkUrl: "/evolution",
                severity: "WARNING",
                dedupeKey: `change:${ch.changeHash}`,
              });
            }
          }

          await prisma.aIModel.update({
            where: { id: existing.id },
            data: {
              name: m.name,
              description: m.description ?? existing.description,
              contextWindow: m.contextWindow ?? existing.contextWindow,
              inputPricePerM: m.inputPricePerM ?? existing.inputPricePerM,
              outputPricePerM: m.outputPricePerM ?? existing.outputPricePerM,
              hasFreeTier: m.hasFreeTier,
              pricingVerified: m.pricingVerified,
              lastSeenAt: new Date(),
            },
          });
          updated++;
        }
      }
    }

    // 3. GitHub Repositories
    if (result.repositories && result.repositories.length > 0) {
      for (const r of result.repositories) {
        const existing = await prisma.repository.findUnique({ where: { externalId: r.externalId } });
        const ageDays = r.repoCreatedAt
          ? Math.max(1, (Date.now() - r.repoCreatedAt.getTime()) / 86_400_000)
          : 365;
        const starsPerDay = r.stars / ageDays;
        const isTrending = starsPerDay >= 5 || r.stars >= 10_000;

        if (!existing) {
          await prisma.repository.create({
            data: {
              externalId: r.externalId,
              fullName: r.fullName,
              name: r.name,
              owner: r.owner,
              description: r.description ?? null,
              language: r.language ?? null,
              stars: r.stars,
              prevStars: r.stars,
              forks: r.forks,
              openIssues: r.openIssues,
              license: r.license ?? null,
              topicsJson: JSON.stringify(r.topics),
              url: r.url,
              isTrending,
              growthScore: Number(starsPerDay.toFixed(2)),
              repoCreatedAt: r.repoCreatedAt ?? null,
              repoUpdatedAt: r.repoUpdatedAt,
            },
          });
          created++;
        } else {
          const changes = detectRepoChanges(existing, r);
          for (const ch of changes) {
            await prisma.historicalChange.upsert({
              where: { changeHash: ch.changeHash },
              update: {},
              create: ch,
            });
          }

          await prisma.repository.update({
            where: { id: existing.id },
            data: {
              prevStars: existing.stars,
              stars: r.stars,
              forks: r.forks,
              openIssues: r.openIssues,
              license: r.license ?? existing.license,
              description: r.description ?? existing.description,
              isTrending,
              growthScore: Number(starsPerDay.toFixed(2)),
              repoUpdatedAt: r.repoUpdatedAt,
              lastCollectedAt: new Date(),
            },
          });
          updated++;
        }
      }
    }

    // 4. arXiv Papers
    if (result.papers && result.papers.length > 0) {
      for (const p of result.papers) {
        const existing = await prisma.researchPaper.findUnique({ where: { externalId: p.externalId } });
        if (existing) {
          duplicates++;
          continue;
        }
        await prisma.researchPaper.create({
          data: {
            externalId: p.externalId,
            title: p.title,
            summary: p.summary,
            authorsJson: JSON.stringify(p.authors),
            categories: JSON.stringify(p.categories),
            primaryCat: p.primaryCat ?? null,
            url: p.url,
            pdfUrl: p.pdfUrl ?? null,
            sourceName: p.sourceName,
            publishedAt: p.publishedAt,
          },
        });
        created++;
      }
    }

    // 5. Security Advisories / Risks
    if (result.risks && result.risks.length > 0) {
      for (const rk of result.risks) {
        const existing = await prisma.riskAlert.findUnique({ where: { externalId: rk.externalId } });
        if (existing) {
          duplicates++;
          continue;
        }
        await prisma.riskAlert.create({
          data: {
            externalId: rk.externalId,
            title: rk.title,
            description: rk.description,
            riskCategory: rk.riskCategory,
            severity: rk.severity,
            cvssScore: rk.cvssScore ?? null,
            affectedProducts: JSON.stringify(rk.affectedProducts),
            advisoryUrl: rk.advisoryUrl ?? null,
            sourceName: rk.sourceName,
            mitigation: rk.mitigation ?? null,
            publishedAt: rk.publishedAt,
          },
        });
        created++;

        if (rk.severity === "CRITICAL" || rk.severity === "HIGH") {
          await notifyUsersOfEvent({
            type: "SECURITY_ALERT",
            title: `${rk.severity}: ${rk.title}`,
            message: `New advisory published by ${rk.sourceName}.`,
            linkUrl: "/risk-radar",
            severity: rk.severity === "CRITICAL" ? "CRITICAL" : "WARNING",
            dedupeKey: `risk:${rk.externalId}`,
          });
        }
      }
    }

    const durationMs = Date.now() - startedAt;

    await Promise.all([
      prisma.sourceRun.update({
        where: { id: runRecord.id },
        data: {
          status: "SUCCESS",
          itemsFetched: fetched,
          itemsCreated: created,
          itemsUpdated: updated,
          itemsDuplicate: duplicates,
          durationMs,
          finishedAt: new Date(),
        },
      }),
      prisma.source.update({
        where: { id: source.id },
        data: {
          lastRunAt: new Date(),
          lastSuccessAt: new Date(),
          lastError: null,
          itemsCollected: { increment: created },
        },
      }),
    ]);

    return {
      sourceId: source.id,
      sourceName: source.name,
      status: "SUCCESS",
      fetched,
      created,
      updated,
      duplicates,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const message = sanitizeErrorMessage(err);
    logger.warn("Source ingestion failed", { source: source.slug, error: message });

    await Promise.all([
      prisma.sourceRun.update({
        where: { id: runRecord.id },
        data: {
          status: "FAILED",
          itemsFetched: fetched,
          itemsCreated: created,
          itemsUpdated: updated,
          itemsDuplicate: duplicates,
          durationMs,
          errorMessage: message,
          finishedAt: new Date(),
        },
      }),
      prisma.source.update({
        where: { id: source.id },
        data: {
          lastRunAt: new Date(),
          lastError: message,
        },
      }),
    ]);

    return {
      sourceId: source.id,
      sourceName: source.name,
      status: "FAILED",
      fetched,
      created,
      updated,
      duplicates,
      durationMs,
      error: message,
    };
  } finally {
    activeRuns.delete(sourceId);
  }
}

export async function runAllSourcesIngestion(): Promise<{
  results: SourceRunSummary[];
  totals: { fetched: number; created: number; updated: number; duplicates: number; failed: number };
}> {
  const sources = await prisma.source.findMany({
    where: { enabled: true },
    orderBy: { type: "asc" },
  });

  const results: SourceRunSummary[] = [];
  for (const source of sources) {
    const summary = await runSingleSourceIngestion(source.id);
    results.push(summary);
  }

  // Recompute derived intelligence layers after collection
  try {
    await recomputeTrendsAndOpportunities();
    await rebuildKnowledgeGraph();
    await generateDailyBriefing();
  } catch (err) {
    logger.warn("Post-ingestion intelligence rebuild error", {
      error: sanitizeErrorMessage(err),
    });
  }

  const totals = results.reduce(
    (acc, r) => ({
      fetched: acc.fetched + r.fetched,
      created: acc.created + r.created,
      updated: acc.updated + r.updated,
      duplicates: acc.duplicates + r.duplicates,
      failed: acc.failed + (r.status === "FAILED" ? 1 : 0),
    }),
    { fetched: 0, created: 0, updated: 0, duplicates: 0, failed: 0 }
  );

  return { results, totals };
}

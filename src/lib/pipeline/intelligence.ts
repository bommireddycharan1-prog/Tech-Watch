import { prisma } from "../db";
import { todayIsoDate } from "../utils";
import { matchTechnologies } from "./extract-entities";
import { calculateTrendScore } from "./trend-score";
import { slugify } from "../utils";

export async function recomputeTrendsAndOpportunities() {
  const articles = await prisma.article.findMany({
    where: { isDuplicateOf: null },
    orderBy: { publishedAt: "desc" },
    take: 400,
    select: { title: true, summary: true, canonicalUrl: true, sourceName: true, publishedAt: true },
  });

  const papers = await prisma.researchPaper.findMany({
    orderBy: { publishedAt: "desc" },
    take: 150,
    select: { title: true, summary: true, url: true, sourceName: true, publishedAt: true },
  });

  const repos = await prisma.repository.findMany({
    orderBy: { stars: "desc" },
    take: 100,
    select: { fullName: true, description: true, url: true, repoUpdatedAt: true, topicsJson: true },
  });

  const bucket = new Map<
    string,
    {
      name: string;
      category: string;
      sources: Set<string>;
      evidence: Array<{ title: string; url: string; source: string; date: string }>;
      recent7d: number;
      prior: number;
      newestMs: number;
      firstMs: number;
    }
  >();

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const ingestItem = (text: string, title: string, url: string, source: string, date: Date) => {
    const matched = matchTechnologies(text);
    const ms = date.getTime();
    for (const tech of matched) {
      const existing = bucket.get(tech.slug) ?? {
        name: tech.name,
        category: tech.category,
        sources: new Set<string>(),
        evidence: [],
        recent7d: 0,
        prior: 0,
        newestMs: ms,
        firstMs: ms,
      };
      existing.sources.add(source);
      if (ms >= sevenDaysAgo) existing.recent7d++;
      else existing.prior++;
      if (ms > existing.newestMs) existing.newestMs = ms;
      if (ms < existing.firstMs) existing.firstMs = ms;
      if (existing.evidence.length < 6 && !existing.evidence.some((e) => e.url === url)) {
        existing.evidence.push({ title, url, source, date: date.toISOString().slice(0, 10) });
      }
      bucket.set(tech.slug, existing);
    }
  };

  for (const a of articles) {
    ingestItem(`${a.title} ${a.summary}`, a.title, a.canonicalUrl, a.sourceName, a.publishedAt);
  }
  for (const p of papers) {
    ingestItem(`${p.title} ${p.summary}`, p.title, p.url, p.sourceName, p.publishedAt);
  }
  for (const r of repos) {
    ingestItem(
      `${r.fullName} ${r.description || ""} ${r.topicsJson}`,
      r.fullName,
      r.url,
      "GitHub",
      r.repoUpdatedAt
    );
  }

  for (const [slug, data] of bucket.entries()) {
    const total = data.recent7d + data.prior;
    const score = calculateTrendScore({
      signalCount: total,
      uniqueSources: data.sources.size,
      newestTimestampMs: data.newestMs,
      recent7dCount: data.recent7d,
      priorCount: data.prior,
    });

    await prisma.technology.upsert({
      where: { slug },
      update: {
        mentions: total,
        trendScore: score.trendScore,
        lastSeenAt: new Date(data.newestMs),
      },
      create: {
        slug,
        name: data.name,
        category: data.category,
        mentions: total,
        trendScore: score.trendScore,
        firstSeenAt: new Date(data.firstMs),
        lastSeenAt: new Date(data.newestMs),
      },
    });

    await prisma.trendObservation.upsert({
      where: { slug },
      update: {
        name: data.name,
        category: data.category,
        description: `Detected across ${data.sources.size} distinct source(s) with ${total} supporting records (${data.recent7d} in the last 7 days).`,
        signalCount: total,
        sourceDiversity: data.sources.size,
        recencyScore: score.recencyScore,
        growthScore: score.growthScore,
        trendScore: score.trendScore,
        confidence: score.confidence,
        potentialImpact: score.potentialImpact,
        lastObservedAt: new Date(data.newestMs),
        evidenceJson: JSON.stringify(data.evidence),
        scoreBreakdown: JSON.stringify(score.breakdown),
      },
      create: {
        slug,
        name: data.name,
        category: data.category,
        description: `Detected across ${data.sources.size} distinct source(s) with ${total} supporting records (${data.recent7d} in the last 7 days).`,
        firstDetectedAt: new Date(data.firstMs),
        lastObservedAt: new Date(data.newestMs),
        signalCount: total,
        sourceDiversity: data.sources.size,
        recencyScore: score.recencyScore,
        growthScore: score.growthScore,
        trendScore: score.trendScore,
        confidence: score.confidence,
        potentialImpact: score.potentialImpact,
        evidenceJson: JSON.stringify(data.evidence),
        scoreBreakdown: JSON.stringify(score.breakdown),
      },
    });

    // Generate evidence-backed opportunity hypotheses for top multi-source trends
    if (data.sources.size >= 2 && total >= 3) {
      const oppSlug = slugify(`opp-${slug}`);
      await prisma.opportunity.upsert({
        where: { slug: oppSlug },
        update: {
          supportingEvidence: JSON.stringify(data.evidence.slice(0, 4)),
          confidence: score.confidence,
        },
        create: {
          slug: oppSlug,
          title: `Tooling & workflow opportunity around ${data.name}`,
          problemIdentified: `Rising cross-source activity (${total} signals across ${data.sources.size} sources) in ${data.name} indicates rapid ecosystem change where monitoring, integration, and reliability tooling often lags adoption.`,
          relevantTechnology: data.name,
          potentialUsers: `Engineering teams, product builders, and technical researchers adopting ${data.name}.`,
          supportingEvidence: JSON.stringify(data.evidence.slice(0, 4)),
          existingAlternatives: "General-purpose developer platforms and ad-hoc internal scripts.",
          limitations: "Signal-based hypothesis derived from publication frequency; validate real user demand before committing resources.",
          suggestedSteps: JSON.stringify([
            `Inspect the ${data.evidence.length} supporting sources below for recurring pain points.`,
            `Check active GitHub repositories tagged with ${data.name} to assess existing open-source coverage.`,
            "Interview target developers to validate willingness to adopt or pay.",
          ]),
          generationMethod: "HYPOTHESIS_SIGNAL",
          confidence: score.confidence,
        },
      });
    }
  }
}

export async function rebuildKnowledgeGraph() {
  const companies = await prisma.company.findMany({ select: { id: true, slug: true, name: true } });
  const models = await prisma.aIModel.findMany({
    take: 60,
    orderBy: { releasedAt: "desc" },
    select: { id: true, name: true, provider: true, companyId: true, category: true, docsUrl: true },
  });
  const articles = await prisma.article.findMany({
    where: { isDuplicateOf: null },
    take: 150,
    orderBy: { publishedAt: "desc" },
    select: { id: true, title: true, canonicalUrl: true, companyId: true, summary: true },
  });

  const companyById = new Map(companies.map((c) => [c.id, c]));

  const upsertEdge = async (edge: {
    sourceType: string;
    sourceId: string;
    sourceLabel: string;
    relation: string;
    targetType: string;
    targetId: string;
    targetLabel: string;
    evidenceUrl?: string | null;
    evidenceNote?: string | null;
    confidence?: number;
  }) => {
    await prisma.entityRelationship.upsert({
      where: {
        sourceType_sourceId_relation_targetType_targetId: {
          sourceType: edge.sourceType,
          sourceId: edge.sourceId,
          relation: edge.relation,
          targetType: edge.targetType,
          targetId: edge.targetId,
        },
      },
      update: {
        evidenceUrl: edge.evidenceUrl ?? null,
        evidenceNote: edge.evidenceNote ?? null,
      },
      create: {
        ...edge,
        evidenceUrl: edge.evidenceUrl ?? null,
        evidenceNote: edge.evidenceNote ?? null,
        confidence: edge.confidence ?? 0.9,
      },
    });
  };

  for (const m of models) {
    const company = m.companyId ? companyById.get(m.companyId) : null;
    if (company) {
      await upsertEdge({
        sourceType: "COMPANY",
        sourceId: company.slug,
        sourceLabel: company.name,
        relation: "DEVELOPS",
        targetType: "MODEL",
        targetId: m.id,
        targetLabel: m.name,
        evidenceUrl: m.docsUrl,
        evidenceNote: `Model catalog lists provider as ${m.provider}.`,
        confidence: 0.95,
      });
    }
    const catId = slugify(m.category);
    await upsertEdge({
      sourceType: "MODEL",
      sourceId: m.id,
      sourceLabel: m.name,
      relation: "RELATED_TO",
      targetType: "TECHNOLOGY",
      targetId: catId,
      targetLabel: m.category.replace(/_/g, " "),
      evidenceUrl: m.docsUrl,
      evidenceNote: "Categorized from model catalog metadata.",
      confidence: 0.85,
    });
  }

  for (const a of articles) {
    if (!a.companyId) continue;
    const company = companyById.get(a.companyId);
    if (!company) continue;
    const techs = matchTechnologies(`${a.title} ${a.summary}`);
    for (const tech of techs.slice(0, 3)) {
      await upsertEdge({
        sourceType: "COMPANY",
        sourceId: company.slug,
        sourceLabel: company.name,
        relation: "ANNOUNCES",
        targetType: "TECHNOLOGY",
        targetId: tech.slug,
        targetLabel: tech.name,
        evidenceUrl: a.canonicalUrl,
        evidenceNote: a.title,
        confidence: 0.8,
      });
    }
  }
}

export async function generateDailyBriefing() {
  const dateKey = todayIsoDate();
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000);

  const [topArticles, recentModels, recentRisks, topRepos] = await Promise.all([
    prisma.article.findMany({
      where: { isDuplicateOf: null, publishedAt: { gte: since } },
      orderBy: [{ importanceScore: "desc" }, { publishedAt: "desc" }],
      take: 10,
      include: { category: { select: { name: true } } },
    }),
    prisma.aIModel.findMany({
      orderBy: { releasedAt: "desc" },
      take: 5,
      select: { id: true, name: true, provider: true, hasFreeTier: true, docsUrl: true },
    }),
    prisma.riskAlert.findMany({
      orderBy: { publishedAt: "desc" },
      take: 5,
      select: { id: true, title: true, severity: true, advisoryUrl: true, sourceName: true },
    }),
    prisma.repository.findMany({
      orderBy: { stars: "desc" },
      take: 5,
      select: { fullName: true, stars: true, language: true, url: true },
    }),
  ]);

  const totalCount = topArticles.length + recentModels.length + recentRisks.length + topRepos.length;

  const sections = [
    {
      title: "Most Important Developments",
      items: topArticles.slice(0, 5).map((a) => ({
        label: a.title,
        meta: `${a.sourceName} · ${a.importance}`,
        url: a.canonicalUrl,
        internalId: a.id,
        type: "ARTICLE",
      })),
    },
    {
      title: "Latest Tracked AI Models",
      items: recentModels.map((m) => ({
        label: m.name,
        meta: `${m.provider}${m.hasFreeTier ? " · Free Tier" : ""}`,
        url: m.docsUrl,
        internalId: m.id,
        type: "MODEL",
      })),
    },
    {
      title: "Active Security Alerts",
      items: recentRisks.map((r) => ({
        label: r.title,
        meta: `${r.severity} · ${r.sourceName}`,
        url: r.advisoryUrl,
        internalId: r.id,
        type: "RISK",
      })),
    },
    {
      title: "Notable Open-Source Repositories",
      items: topRepos.map((r) => ({
        label: r.fullName,
        meta: `${r.stars.toLocaleString()} stars${r.language ? ` · ${r.language}` : ""}`,
        url: r.url,
        internalId: r.fullName,
        type: "REPOSITORY",
      })),
    },
  ].filter((s) => s.items.length > 0);

  const summary =
    totalCount === 0
      ? "No developments have been collected yet. Trigger ingestion from Admin Dashboard or run `npm run ingest` to populate live intelligence."
      : `Compiled from ${topArticles.length} recent developments, ${recentModels.length} latest AI models, ${recentRisks.length} security advisories, and ${topRepos.length} tracked repositories. Every item links directly to its original source.`;

  return prisma.dailyBriefing.upsert({
    where: { briefingDate: dateKey },
    update: {
      title: `Daily Technology Intelligence Briefing — ${dateKey}`,
      executiveSummary: summary,
      highlightsJson: JSON.stringify(sections),
      generationMethod: "DETERMINISTIC",
      itemCount: totalCount,
    },
    create: {
      briefingDate: dateKey,
      title: `Daily Technology Intelligence Briefing — ${dateKey}`,
      executiveSummary: summary,
      highlightsJson: JSON.stringify(sections),
      generationMethod: "DETERMINISTIC",
      itemCount: totalCount,
    },
  });
}

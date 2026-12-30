import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { answerResearchWithFallback, type ResearchContextItem } from "@/lib/ai";
import { researchQuerySchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";
import { getAIStatusInfo } from "@/lib/env";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const parsed = researchQuerySchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Please enter a valid research question.", 400, parsed.error.flatten().fieldErrors);
  }

  const { question, sessionId } = parsed.data;
  const user = await getCurrentUser();

  // Extract keywords for grounded database retrieval
  const stopWords = new Set(["what", "are", "the", "most", "which", "how", "why", "who", "this", "that", "with", "from", "about", "recently", "latest", "compare", "new", "now", "for", "and", "can", "you"]);
  const terms = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w))
    .slice(0, 6);

  const searchTerms = terms.length > 0 ? terms : [question.slice(0, 40)];

  const [articles, models, repos, papers, risks, changes] = await Promise.all([
    prisma.article.findMany({
      where: {
        isDuplicateOf: null,
        OR: searchTerms.flatMap((t) => [
          { title: { contains: t } },
          { summary: { contains: t } },
        ]),
      },
      orderBy: { publishedAt: "desc" },
      take: 6,
      select: { title: true, summary: true, sourceName: true, canonicalUrl: true, publishedAt: true },
    }),
    prisma.aIModel.findMany({
      where: {
        OR: searchTerms.flatMap((t) => [
          { name: { contains: t } },
          { provider: { contains: t } },
          { category: { contains: t.toUpperCase() } },
          { description: { contains: t } },
        ]),
      },
      orderBy: { releasedAt: "desc" },
      take: 5,
      select: { name: true, provider: true, category: true, description: true, contextWindow: true, inputPricePerM: true, hasFreeTier: true, docsUrl: true, releasedAt: true },
    }),
    prisma.repository.findMany({
      where: {
        OR: searchTerms.flatMap((t) => [
          { fullName: { contains: t } },
          { description: { contains: t } },
          { topicsJson: { contains: t } },
        ]),
      },
      orderBy: { stars: "desc" },
      take: 5,
      select: { fullName: true, description: true, stars: true, language: true, url: true, repoUpdatedAt: true },
    }),
    prisma.researchPaper.findMany({
      where: {
        OR: searchTerms.flatMap((t) => [
          { title: { contains: t } },
          { summary: { contains: t } },
        ]),
      },
      orderBy: { publishedAt: "desc" },
      take: 4,
      select: { title: true, summary: true, sourceName: true, url: true, publishedAt: true },
    }),
    prisma.riskAlert.findMany({
      where: {
        OR: searchTerms.flatMap((t) => [
          { title: { contains: t } },
          { description: { contains: t } },
        ]),
      },
      orderBy: { publishedAt: "desc" },
      take: 3,
      select: { title: true, description: true, severity: true, sourceName: true, advisoryUrl: true, publishedAt: true },
    }),
    prisma.historicalChange.findMany({
      where: {
        OR: searchTerms.map((t) => ({ entityName: { contains: t } })),
      },
      orderBy: { detectedAt: "desc" },
      take: 3,
      select: { entityName: true, field: true, previousValue: true, newValue: true, sourceUrl: true, detectedAt: true },
    }),
  ]);

  const context: ResearchContextItem[] = [
    ...articles.map((a) => ({
      type: "ARTICLE" as const,
      title: a.title,
      snippet: a.summary,
      source: a.sourceName,
      url: a.canonicalUrl,
      date: a.publishedAt.toISOString().slice(0, 10),
    })),
    ...models.map((m) => ({
      type: "MODEL" as const,
      title: `${m.name} (${m.provider})`,
      snippet: `${m.category} model. Context: ${m.contextWindow ?? "N/A"}. Input price: ${m.inputPricePerM !== null ? `$${m.inputPricePerM}/1M` : "N/A"}. Free tier: ${m.hasFreeTier ? "Yes" : "No"}. ${m.description || ""}`,
      source: m.provider,
      url: m.docsUrl,
      date: (m.releasedAt || new Date()).toISOString().slice(0, 10),
    })),
    ...repos.map((r) => ({
      type: "REPOSITORY" as const,
      title: r.fullName,
      snippet: `${r.stars.toLocaleString()} stars · ${r.language || "Multi"}. ${r.description || ""}`,
      source: "GitHub",
      url: r.url,
      date: r.repoUpdatedAt.toISOString().slice(0, 10),
    })),
    ...papers.map((p) => ({
      type: "PAPER" as const,
      title: p.title,
      snippet: p.summary,
      source: p.sourceName,
      url: p.url,
      date: p.publishedAt.toISOString().slice(0, 10),
    })),
    ...risks.map((rk) => ({
      type: "RISK" as const,
      title: rk.title,
      snippet: `${rk.severity}: ${rk.description}`,
      source: rk.sourceName,
      url: rk.advisoryUrl,
      date: rk.publishedAt.toISOString().slice(0, 10),
    })),
    ...changes.map((c) => ({
      type: "CHANGE" as const,
      title: `${c.entityName}: ${c.field}`,
      snippet: `Changed from ${c.previousValue ?? "N/A"} to ${c.newValue ?? "N/A"}`,
      source: "Evolution Tracker",
      url: c.sourceUrl,
      date: c.detectedAt.toISOString().slice(0, 10),
    })),
  ];

  // If question asks about "this week" or "free" and terms yielded nothing, fallback to recent/free highlights
  if (context.length === 0 && question.toLowerCase().includes("free")) {
    const freeModels = await prisma.aIModel.findMany({
      where: { hasFreeTier: true },
      orderBy: { releasedAt: "desc" },
      take: 8,
    });
    for (const m of freeModels) {
      context.push({
        type: "MODEL",
        title: `${m.name} (${m.provider})`,
        snippet: `Free tier available. Context: ${m.contextWindow ?? "N/A"}. Category: ${m.category}.`,
        source: m.sourceName,
        url: m.docsUrl,
        date: (m.releasedAt || new Date()).toISOString().slice(0, 10),
      });
    }
  }

  const result = await answerResearchWithFallback(question, context);

  // Persist history if authenticated
  let activeSessionId: string | null = null;
  if (user) {
    if (sessionId) {
      const existing = await prisma.researchSession.findFirst({
        where: { id: sessionId, userId: user.id },
      });
      if (existing) activeSessionId = existing.id;
    }
    if (!activeSessionId) {
      const created = await prisma.researchSession.create({
        data: { userId: user.id, title: question.slice(0, 100) },
      });
      activeSessionId = created.id;
    }

    await prisma.researchMessage.createMany({
      data: [
        { sessionId: activeSessionId, role: "USER", content: question },
        {
          sessionId: activeSessionId,
          role: "ASSISTANT",
          content: result.answer,
          citationsJson: JSON.stringify(result.citations),
          method: result.method,
        },
      ],
    });
  }

  return NextResponse.json({
    sessionId: activeSessionId,
    ...result,
    aiStatus: getAIStatusInfo(),
  });
}

import { prisma } from "@/lib/db";
import { liveWebSearch } from "@/lib/tinyfish";
import { fetchArticlePageText } from "@/lib/article-fetcher";
import { analyzeArticleWithFallback } from "@/lib/ai";
import { generateWithKeyPool } from "@/lib/ai/pool";
import { detectAgentGoal, detectInstantCommandWithReply, type AssistantAction } from "./commands";
export { detectAgentGoal };

export interface AgentRunInput {
  message: string;
  userId: string | null;
  currentPath: string;
  screenContext?: string;
}

export interface AgentRunResult {
  reply: string;
  expression: "happy" | "talking" | "thinking" | "warning";
  action: AssistantAction;
  provider: string;
  model?: string | null;
  agentSteps: string[];
}

export interface AgentPlan {
  wantsSearch: boolean;
  searchQuery: string;
  wantsAnalyze: boolean;
  wantsSave: boolean;
  wantsMonitor: boolean;
  wantsAlerts: boolean;
}

export function extractAgentPlan(message: string): AgentPlan {
  const wantsAnalyze = /\b(analyz|analyse|summariz|summarise|explain|break\s+down|read)\b/i.test(message);
  const wantsSave = /\b(save|bookmark|store\s+in\s+saved)\b/i.test(message);
  const wantsMonitor =
    /\b(monitor|track|watch|create\s+(an?\s+)?agent|set\s*up\s+(an?\s+)?agent)\b/i.test(message) &&
    /\b(daily|weekly|hourly|automatically|agent|updates?|news|prices?|alerts?)\b/i.test(message);
  const wantsAlerts = /\b(alerts?|notifications?)\b/i.test(message) && /\b(check|read|list|show|what|latest)\b/i.test(message);
  const wantsSearch = /\b(find|search|fetch|latest\s+news|look\s+up|get\s+latest)\b/i.test(message) || wantsAnalyze || wantsSave;

  // Clean conversational verbs out to form a sharp search query
  const searchQuery = message
    .replace(
      /\b(please|can\s+you|could\s+you|find|search(?:\s+for)?|fetch|get|the|latest|news|articles?|about|on|and|then|also|analyze|analyse|it|this|that|top|first|one|save|saved|bookmark|in\s+the\s+save\s+news|in\s+saved\s+news|to\s+saved\s+news|in\s+saved|explain|simply|briefly|summarize|summarise|to\s+me|for\s+me|create\s+an?\s+agent\s+to|monitor|track|daily|weekly|hourly|automatically|so|you)\b/gi,
      " "
    )
    .replace(/[.,?!]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

  return {
    wantsSearch,
    searchQuery,
    wantsAnalyze,
    wantsSave,
    wantsMonitor,
    wantsAlerts,
  };
}

function cleanSpeech(text: string): string {
  return text.replace(/[*#`]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Executes a real multi-step TECH WATCH agent workflow using existing database,
 * TinyFish live search, webpage fetcher, AI analysis, bookmarks, and research agents.
 */
export async function runTechBotAgent(input: AgentRunInput): Promise<AgentRunResult> {
  const plan = extractAgentPlan(input.message);
  const stepsExecuted: string[] = [];
  let provider = "techbot-agent";
  let model: string | null = null;
  let action: AssistantAction = { type: "none" };

  // 0a. If user asks to explain an ALREADY-OPEN modal/analysis on screen (e.g. "you analyze it so explain it simply"),
  // explain the visible screen content directly instead of running a pointless web search!
  const hasOpenModal = Boolean(input.screenContext && /OPEN MODAL:/i.test(input.screenContext));
  const referencesCurrentItem = /\b(this|it|that|above|screen|modal|analysis)\b/i.test(input.message);
  if (hasOpenModal && referencesCurrentItem && plan.wantsAnalyze && !plan.wantsSave && !plan.wantsMonitor) {
    const screenExplain = await generateWithKeyPool({
      purpose: "assistant",
      system:
        "You are TechBot, an autonomous Voice AI Agent. Explain the article / analysis currently visible on the user's screen clearly, completely, and simply in the EXACT same language the user spoke (Telugu, English, Hindi, etc.). Never reply with just 'Done.' — give a rich, easy-to-understand spoken explanation. No markdown, no bullets, no asterisks.",
      user: `User asked: ${input.message}\n\nWhat is currently on screen:\n${input.screenContext}`,
      jsonMode: false,
    }).catch(() => null);

    const text =
      screenExplain?.text ||
      input.screenContext!
        .replace(/^OPEN MODAL:\s*/i, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 900);

    return {
      reply: cleanSpeech(text),
      expression: "talking",
      action: { type: "none" },
      provider: screenExplain?.provider || "screen-context",
      model: screenExplain?.model || null,
      agentSteps: ["Read open modal analysis and explained simply"],
    };
  }

  // 0b. If the user asked for a simple compound action without article search (e.g. "open settings and dark mode")
  if (!plan.wantsAnalyze && !plan.wantsSave && !plan.wantsMonitor && !plan.wantsAlerts) {
    const fallbackCmd = detectInstantCommandWithReply(input.message);
    if (fallbackCmd && fallbackCmd.action.type !== "none") {
      return {
        reply: fallbackCmd.confirmText || "Done.",
        expression: "happy",
        action: fallbackCmd.action,
        provider,
        model,
        agentSteps: [`Executed ${fallbackCmd.action.type}`],
      };
    }
  }

  // 1. Optional: check recent alerts if asked
  if (plan.wantsAlerts && input.userId && !plan.wantsAnalyze && !plan.wantsSave) {
    const alerts = await prisma.notification.findMany({
      where: { userId: input.userId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { title: true, severity: true },
    });
    stepsExecuted.push(`Checked ${alerts.length} latest alerts`);
    const summary =
      alerts.length > 0
        ? `Your latest alerts are: ${alerts.map((a) => a.title).join(". ")}.`
        : "You have no recent alerts right now.";
    return {
      reply: cleanSpeech(summary),
      expression: "happy",
      action: { type: "navigate", target: "/notifications" },
      provider,
      model,
      agentSteps: stepsExecuted,
    };
  }

  // 2. Optional: create a background monitoring ResearchTask in /agents
  if (plan.wantsMonitor) {
    if (!input.userId) {
      return {
        reply: "Please sign in first so I can create a monitoring agent for your account.",
        expression: "warning",
        action: { type: "navigate", target: "/login" },
        provider,
        model,
        agentSteps: ["Auth required for agent creation"],
      };
    }
    const frequencyMinutes = /\bhourly\b/i.test(input.message)
      ? 60
      : /\bweekly\b/i.test(input.message)
        ? 10080
        : 1440;
    const frequencyLabel =
      frequencyMinutes === 60 ? "hourly" : frequencyMinutes === 10080 ? "weekly" : "daily";
    const title = (plan.searchQuery || input.message.slice(0, 60)).trim();
    const keywords = title.split(/\s+/).filter((w) => w.length >= 3).slice(0, 8);
    await prisma.researchTask.create({
      data: {
        userId: input.userId,
        title: title.slice(0, 120),
        objective: input.message.slice(0, 500),
        keywordsJson: JSON.stringify(keywords),
        categoriesJson: JSON.stringify([]),
        sourcesJson: JSON.stringify([]),
        frequencyMinutes,
        notifyOnMatch: true,
        status: "ACTIVE",
      },
    });
    stepsExecuted.push(`Created ${frequencyLabel} monitoring agent: "${title}"`);
    action = { type: "navigate", target: "/agents" };
    if (!plan.wantsAnalyze && !plan.wantsSave) {
      return {
        reply: cleanSpeech(
          `Done! I created a ${frequencyLabel} monitoring agent for ${title} and opened Research Agents for you.`
        ),
        expression: "happy",
        action,
        provider,
        model,
        agentSteps: stepsExecuted,
      };
    }
  }

  // 3. Search local DB first, then TinyFish live web search
  let topArticle: {
    id: string;
    title: string;
    summary: string;
    url: string;
    sourceName: string;
    publishedAt: string;
  } | null = null;

  if (plan.wantsSearch && plan.searchQuery.length >= 2) {
    const kws = plan.searchQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 5);

    const dbHits =
      kws.length > 0
        ? await prisma.article.findMany({
            where: {
              isDuplicateOf: null,
              OR: kws.flatMap((kw) => [
                { title: { contains: kw } },
                { summary: { contains: kw } },
              ]),
            },
            orderBy: [{ collectedAt: "desc" }, { publishedAt: "desc" }],
            take: 8,
            select: {
              id: true,
              title: true,
              summary: true,
              canonicalUrl: true,
              sourceName: true,
              publishedAt: true,
            },
          })
        : [];

    // Rank articles by how many query keywords match
    const scoredHits = dbHits
      .map((h) => {
        const hay = `${h.title} ${h.summary}`.toLowerCase();
        const score = kws.filter((kw) => hay.includes(kw)).length;
        return { h, score };
      })
      .sort((a, b) => b.score - a.score);

    const bestHit = scoredHits[0];
    if (bestHit && bestHit.score >= Math.min(2, kws.length)) {
      const h = bestHit.h;
      topArticle = {
        id: h.id,
        title: h.title,
        summary: h.summary,
        url: h.canonicalUrl,
        sourceName: h.sourceName,
        publishedAt: h.publishedAt.toISOString().slice(0, 10),
      };
      stepsExecuted.push(`Found local article: "${h.title}"`);
    } else {
      const web = await liveWebSearch(plan.searchQuery).catch(() => ({
        provider: "none",
        results: [] as Array<{ title: string; url: string; snippet: string; source: string }>,
      }));
      if (web.results.length > 0) {
        const w = web.results[0];
        topArticle = {
          id: `web:${w.url.slice(0, 120)}`,
          title: w.title,
          summary: w.snippet || w.title,
          url: w.url,
          sourceName: w.source || "TinyFish Web",
          publishedAt: new Date().toISOString().slice(0, 10),
        };
        stepsExecuted.push(`Found live web result via TinyFish: "${w.title}"`);
      }
    }
  }

  if (!topArticle) {
    return {
      reply: cleanSpeech(
        `I searched both your database and the live web for ${plan.searchQuery || "that topic"}, but couldn't find a matching article right now.`
      ),
      expression: "warning",
      action: plan.searchQuery ? { type: "search", target: plan.searchQuery } : { type: "none" },
      provider,
      model,
      agentSteps: stepsExecuted,
    };
  }

  // 4. Fetch full webpage & run real AI Analysis if requested
  let analysisSummary = topArticle.summary;
  if (plan.wantsAnalyze) {
    const fullText = await fetchArticlePageText(topArticle.url, 18000).catch(() => "");
    const analysis = await analyzeArticleWithFallback({
      title: topArticle.title,
      summary: topArticle.summary,
      content: fullText.length > topArticle.summary.length ? fullText : topArticle.summary,
      sourceName: topArticle.sourceName,
      url: topArticle.url,
      publishedAt: topArticle.publishedAt,
    });
    provider = analysis.provider;
    model = analysis.model;
    analysisSummary = [analysis.summary, analysis.whyItMatters].filter(Boolean).join(" ") || topArticle.summary;
    stepsExecuted.push(`Analyzed full article via ${analysis.provider}${analysis.model ? ` (${analysis.model})` : ""}`);
  }

  // 5. Save to Saved News (Bookmark) if requested & signed in
  let savedNote = "";
  if (plan.wantsSave) {
    if (input.userId) {
      await prisma.bookmark.upsert({
        where: {
          userId_entityType_entityId: {
            userId: input.userId,
            entityType: "ARTICLE",
            entityId: topArticle.id,
          },
        },
        update: { title: topArticle.title.slice(0, 300), url: topArticle.url },
        create: {
          userId: input.userId,
          entityType: "ARTICLE",
          entityId: topArticle.id,
          title: topArticle.title.slice(0, 300),
          url: topArticle.url,
          sourceName: topArticle.sourceName.slice(0, 180),
        },
      });
      stepsExecuted.push("Saved article to Saved News");
      savedNote = "I also saved it to your Saved News. ";
      action = { type: "navigate", target: "/watchlists" };
    } else {
      savedNote = "Please sign in if you want me to save articles to Saved News. ";
    }
  } else {
    action = { type: "search", target: plan.searchQuery };
  }

  // 6. Polish spoken reply in the user's exact language if AI pool is available
  const rawReport = `${savedNote}Here is the top story: ${topArticle.title}. ${analysisSummary}`;
  const polish = await generateWithKeyPool({
    purpose: "assistant",
    system:
      "You are TechBot Agent. Deliver the completed multi-step result warmly and naturally in the EXACT same language the user spoke (Telugu, English, Hindi, etc.). No markdown, no bullets, no asterisks.",
    user: `User asked: ${input.message}\n\nSteps completed:\n${stepsExecuted.join("\n")}\n\nResult to explain simply:\n${rawReport}`,
    jsonMode: false,
  }).catch(() => null);

  if (polish?.text) {
    provider = polish.provider;
    model = polish.model;
  }

  return {
    reply: cleanSpeech(polish?.text || rawReport),
    expression: "happy",
    action,
    provider,
    model,
    agentSteps: stepsExecuted,
  };
}

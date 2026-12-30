import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateWithKeyPool } from "@/lib/ai/pool";
import { liveWebSearch } from "@/lib/tinyfish";
import { jsonError, verifyOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const ALLOWED_ROUTES = [
  "/",
  "/ai-centre",
  "/news",
  "/products",
  "/developers",
  "/companies",
  "/companies/openai",
  "/companies/anthropic",
  "/companies/nvidia",
  "/companies/google",
  "/companies/groq",
  "/research",
  "/future-radar",
  "/knowledge-graph",
  "/evolution",
  "/risk-radar",
  "/opportunities",
  "/agents",
  "/watchlists",
  "/notifications",
  "/search",
  "/settings",
  "/admin",
] as const;

const assistantSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  currentPath: z.string().max(120).default("/"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1200),
      })
    )
    .max(10)
    .default([]),
});

export interface AssistantAction {
  type: "navigate" | "scroll" | "theme" | "search" | "focus" | "none";
  target?: string;
}

function isGreeting(msg: string): boolean {
  const cleaned = msg.toLowerCase().replace(/[^a-z\s]/g, "").trim();
  return /^(hi|hii|hlo|hello|hey|heyy|yo|sup|namaste|vanakkam|hola|good morning|good afternoon|good evening|how are you)$/.test(
    cleaned
  );
}

function inferRouteFromHistory(history: Array<{ role: string; content: string }>): string | null {
  const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content.toLowerCase() || "";
  if (lastAssistant.includes("openai")) return "/companies/openai";
  if (lastAssistant.includes("claude") || lastAssistant.includes("anthropic")) return "/companies/anthropic";
  if (lastAssistant.includes("nvidia")) return "/companies/nvidia";
  if (lastAssistant.includes("gemini") || lastAssistant.includes("google")) return "/companies/google";
  if (lastAssistant.includes("groq")) return "/companies/groq";
  if (lastAssistant.includes("news")) return "/news";
  if (lastAssistant.includes("model")) return "/ai-centre";
  if (lastAssistant.includes("risk") || lastAssistant.includes("security")) return "/risk-radar";
  if (lastAssistant.includes("setting")) return "/settings";
  if (lastAssistant.includes("admin")) return "/admin";
  return null;
}

function detectImmediateAction(
  msg: string,
  history: Array<{ role: string; content: string }>
): {
  action: AssistantAction;
  expression: "happy" | "thinking" | "talking" | "warning" | "walking";
  quickReply?: string;
} {
  const lower = msg.toLowerCase().trim();

  if (/\b(light mode|white mode|day mode)\b/.test(lower)) {
    return { action: { type: "theme", target: "light" }, expression: "happy", quickReply: "Switched to light mode." };
  }
  if (/\b(dark mode|night mode)\b/.test(lower)) {
    return { action: { type: "theme", target: "dark" }, expression: "happy", quickReply: "Switched to dark mode." };
  }
  if (/\b(scroll down|go down|next section|slide down)\b/.test(lower)) {
    return { action: { type: "scroll", target: "down" }, expression: "walking", quickReply: "Scrolling down." };
  }
  if (/\b(scroll up|go up|back to top|slide up)\b/.test(lower)) {
    return { action: { type: "scroll", target: "top" }, expression: "walking", quickReply: "Back to the top." };
  }

  // Handle follow-up confirmations like "open it", "yes open", "yes", "go ahead"
  if (/^(yes|yeah|yep|sure|okay|ok|open it|go ahead|yes open|yes please|open that)$/.test(lower)) {
    const inferred = inferRouteFromHistory(history);
    if (inferred) {
      return {
        action: { type: "navigate", target: inferred },
        expression: "walking",
        quickReply: "Opening it right now.",
      };
    }
  }

  const hasNavVerb = /\b(open|go to|show|take me|navigate|launch|switch to|visit)\b/.test(lower);
  const routeMap: Array<{ re: RegExp; route: string; label: string }> = [
    { re: /\b(openai|sam altman|chatgpt)\b/, route: "/companies/openai", label: "OpenAI" },
    { re: /\b(claude|anthropic)\b/, route: "/companies/anthropic", label: "Claude" },
    { re: /\b(nvidia|cuda|blackwell)\b/, route: "/companies/nvidia", label: "NVIDIA" },
    { re: /\b(gemini|google|deepmind)\b/, route: "/companies/google", label: "Google Gemini" },
    { re: /\b(groq|lpu)\b/, route: "/companies/groq", label: "Groq" },
    { re: /\b(models?|ai centre|ai center|compare)\b/, route: "/ai-centre", label: "AI Models" },
    { re: /\b(news|feed|articles?)\b/, route: "/news", label: "AI and Tech News" },
    { re: /\b(risk|security|cve|alert|alerts)\b/, route: "/risk-radar", label: "Risk Radar" },
    { re: /\b(evolution|changes?|what changed)\b/, route: "/evolution", label: "Evolution Tracker" },
    { re: /\b(radar|future|trends?)\b/, route: "/future-radar", label: "Future Radar" },
    { re: /\b(graph|map|relationship)\b/, route: "/knowledge-graph", label: "Relationship Map" },
    { re: /\b(products?|launch|launches)\b/, route: "/products", label: "Product Tracker" },
    { re: /\b(github|developer|developers|repo|repos)\b/, route: "/developers", label: "Developer Hub" },
    { re: /\b(companies|labs)\b/, route: "/companies", label: "Companies" },
    { re: /\b(agents?|monitor)\b/, route: "/agents", label: "Research Agents" },
    { re: /\b(watchlist|watchlists|saved|bookmark|bookmarks)\b/, route: "/watchlists", label: "Watchlists" },
    { re: /\b(notification|notifications)\b/, route: "/notifications", label: "Alerts" },
    { re: /\b(settings?|keys?|api key|api keys)\b/, route: "/settings", label: "Settings" },
    { re: /\b(admin|console)\b/, route: "/admin", label: "Admin Console" },
    { re: /\b(research)\b/, route: "/research", label: "Research Engine" },
    { re: /\b(home|dashboard|overview)\b/, route: "/", label: "Overview" },
  ];

  if (hasNavVerb) {
    for (const r of routeMap) {
      if (r.re.test(lower)) {
        return {
          action: { type: "navigate", target: r.route },
          expression: "walking",
          quickReply: `Opening ${r.label} right now.`,
        };
      }
    }
  }

  return { action: { type: "none" }, expression: "talking" };
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);

  const parsed = assistantSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Please provide a valid message.", 400);

  const { message, currentPath, history } = parsed.data;
  const det = detectImmediateAction(message, history);

  // Instant immediate navigation/theme/scroll — never ask permission first!
  if (det.action.type !== "none") {
    return NextResponse.json({
      reply: det.quickReply || "Done!",
      expression: det.expression,
      action: det.action,
      provider: "action",
      searchProvider: "none",
      sources: [],
    });
  }

  if (isGreeting(message)) {
    return NextResponse.json({
      reply: "Hey! I'm listening. Ask me anything about AI news or the web, or tell me which page to open.",
      expression: "happy",
      action: { type: "none" },
      provider: "greeting",
      searchProvider: "none",
      sources: [],
    });
  }

  // Pull BOTH local DB intelligence AND live TinyFish / web search in parallel!
  const stopWords = new Set([
    "the", "and", "for", "that", "this", "with", "about", "what", "when", "where", "who",
    "how", "open", "show", "tell", "give", "can", "you", "please", "from", "into", "our",
    "latest", "news", "today", "update", "updates", "now", "recent", "something", "me",
  ]);
  const keywords = message
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w))
    .slice(0, 6);

  const [matchedArticles, latestArticles, webSearch] = await Promise.all([
    keywords.length > 0
      ? prisma.article.findMany({
          where: {
            isDuplicateOf: null,
            OR: keywords.flatMap((k) => [
              { title: { contains: k } },
              { summary: { contains: k } },
            ]),
          },
          orderBy: { publishedAt: "desc" },
          take: 5,
          select: { title: true, summary: true, sourceName: true, publishedAt: true, canonicalUrl: true },
        })
      : Promise.resolve([]),
    prisma.article.findMany({
      where: { isDuplicateOf: null },
      orderBy: { publishedAt: "desc" },
      take: 4,
      select: { title: true, summary: true, sourceName: true, publishedAt: true, canonicalUrl: true },
    }),
    liveWebSearch(message),
  ]);

  const dbArticles = matchedArticles.length > 0 ? matchedArticles : latestArticles;

  const contextLines = [
    ...webSearch.results.map((w) => `[LIVE WEB] (${w.source}) ${w.title}: ${w.snippet}`),
    ...dbArticles.map(
      (a) => `[TECH WATCH ${a.publishedAt.toISOString().slice(0, 10)}] (${a.sourceName}) ${a.title}: ${a.summary.slice(0, 180)}`
    ),
  ].join("\n");

  const systemPrompt = `You are TechBot, a warm, natural, human-sounding voice assistant inside TECH WATCH.
RULES:
1. Automatically reply in the EXACT SAME LANGUAGE the user spoke (Telugu, Hindi, Tamil, English, etc.). Never mention language settings.
2. Speak naturally and concisely like a real human (1-3 smooth sentences, NO markdown, NO bullet lists, NO asterisks).
3. Answer ANY question accurately using the LIVE WEB results (from TinyFish/web) and TECH WATCH database below. Clearly mention if something is a rumor or prediction.
4. NEVER ask "May I open this page?" or "Would you like me to open it?" — if the user asked to open/show a page, JUST return the navigate action immediately!
Available internal routes: ${ALLOWED_ROUTES.join(", ")}. Current page: ${currentPath}.
Return ONLY valid JSON:
{"reply":"natural spoken answer","expression":"happy|thinking|talking|warning|walking","action":{"type":"navigate|scroll|theme|search|none","target":"optional route, dark/light, up/down/top, or search query"}}`;

  const historyText = history
    .slice(-6)
    .map((h) => `${h.role === "user" ? "User" : "TechBot"}: ${h.content}`)
    .join("\n");

  const llm = await generateWithKeyPool({
    system: systemPrompt,
    user: `${historyText ? `Conversation:\n${historyText}\n\n` : ""}Live web & database context:\n${contextLines || "No live context."}\n\nUser said: ${message}`,
    jsonMode: false,
  });

  if (llm?.text) {
    try {
      const cleaned = llm.text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      const obj = JSON.parse(match ? match[0] : cleaned) as {
        reply?: string;
        expression?: string;
        action?: AssistantAction;
      };

      let safeAction: AssistantAction = { type: "none" };
      if (obj.action && typeof obj.action.type === "string") {
        if (
          obj.action.type === "navigate" &&
          obj.action.target &&
          (ALLOWED_ROUTES as readonly string[]).includes(obj.action.target)
        ) {
          safeAction = { type: "navigate", target: obj.action.target };
        } else if (obj.action.type === "theme" && (obj.action.target === "dark" || obj.action.target === "light")) {
          safeAction = obj.action;
        } else if (obj.action.type === "scroll" && obj.action.target) {
          safeAction = obj.action;
        } else if (obj.action.type === "search" && obj.action.target) {
          safeAction = obj.action;
        }
      }

      const validExpr = ["happy", "thinking", "talking", "warning", "walking"].includes(
        obj.expression || ""
      )
        ? (obj.expression as "happy" | "thinking" | "talking" | "warning" | "walking")
        : "talking";

      return NextResponse.json({
        reply: (obj.reply || "Got it!").replace(/[*#`]/g, ""),
        expression: validExpr,
        action: safeAction,
        provider: llm.provider,
        searchProvider: webSearch.provider,
        sources: [
          ...webSearch.results.slice(0, 2).map((w) => ({ title: w.title, url: w.url, source: w.source })),
          ...dbArticles.slice(0, 2).map((a) => ({ title: a.title, url: a.canonicalUrl, source: a.sourceName })),
        ],
      });
    } catch {
      return NextResponse.json({
        reply: llm.text.replace(/[*#`]/g, "").slice(0, 380),
        expression: "talking",
        action: { type: "none" },
        provider: llm.provider,
        searchProvider: webSearch.provider,
        sources: [],
      });
    }
  }

  // Natural live-search fallback when LLM is temporarily unavailable
  const topLive = webSearch.results[0] || (dbArticles[0] ? { title: dbArticles[0].title, source: dbArticles[0].sourceName } : null);
  const fallbackReply = topLive
    ? `Here's the latest I found live: ${topLive.title}, from ${topLive.source}.`
    : "I'm listening — ask me about any latest AI news or tell me which page to open.";

  return NextResponse.json({
    reply: fallbackReply,
    expression: "talking",
    action: { type: "none" },
    provider: "live-fallback",
    searchProvider: webSearch.provider,
    sources: webSearch.results.slice(0, 3).map((w) => ({ title: w.title, url: w.url, source: w.source })),
  });
}

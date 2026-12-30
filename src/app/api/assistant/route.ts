import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateWithKeyPool } from "@/lib/ai/pool";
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
  return /^(hi|hii|hlo|hello|hey|heyy|yo|sup|namaste|vanakkam|hola|good morning|good afternoon|good evening|how are you|who are you|what can you do)$/.test(
    cleaned
  );
}

function detectDeterministicAction(msg: string): {
  action: AssistantAction;
  expression: "happy" | "thinking" | "talking" | "warning" | "walking";
  quickReply?: string;
} {
  const lower = msg.toLowerCase();

  if (/\b(light mode|white mode|day mode)\b/.test(lower)) {
    return {
      action: { type: "theme", target: "light" },
      expression: "happy",
      quickReply: "Done! Switched to light mode.",
    };
  }
  if (/\b(dark mode|night mode)\b/.test(lower)) {
    return {
      action: { type: "theme", target: "dark" },
      expression: "happy",
      quickReply: "Done! Switched back to dark mode.",
    };
  }
  if (/\bscroll down\b|\bgo down\b|\bnext section\b|\bslide down\b/.test(lower)) {
    return {
      action: { type: "scroll", target: "down" },
      expression: "walking",
      quickReply: "Scrolling down for you.",
    };
  }
  if (/\bscroll up\b|\bgo up\b|\bback to top\b|\bslide up\b/.test(lower)) {
    return {
      action: { type: "scroll", target: "top" },
      expression: "walking",
      quickReply: "Going back up to the top.",
    };
  }

  const routeMap: Array<{ re: RegExp; route: string; label: string }> = [
    { re: /\b(open|go to|show|take me to)\b.*\b(openai|sam altman|chatgpt)\b/, route: "/companies/openai", label: "OpenAI" },
    { re: /\b(open|go to|show|take me to)\b.*\b(claude|anthropic)\b/, route: "/companies/anthropic", label: "Claude and Anthropic" },
    { re: /\b(open|go to|show|take me to)\b.*\b(nvidia|cuda|blackwell)\b/, route: "/companies/nvidia", label: "NVIDIA" },
    { re: /\b(open|go to|show|take me to)\b.*\b(gemini|google|deepmind)\b/, route: "/companies/google", label: "Google Gemini" },
    { re: /\b(open|go to|show|take me to)\b.*\b(groq|lpu)\b/, route: "/companies/groq", label: "Groq" },
    { re: /\b(open|go to|show|take me to)\b.*\b(models?|ai centre|ai center|compare)\b/, route: "/ai-centre", label: "AI Models" },
    { re: /\b(open|go to|show|take me to)\b.*\b(news|feed|articles)\b/, route: "/news", label: "AI and Tech News" },
    { re: /\b(open|go to|show|take me to)\b.*\b(risk|security|cve|alert)\b/, route: "/risk-radar", label: "Risk Radar" },
    { re: /\b(open|go to|show|take me to)\b.*\b(evolution|changes?|what changed)\b/, route: "/evolution", label: "Evolution Tracker" },
    { re: /\b(open|go to|show|take me to)\b.*\b(radar|future|trends?)\b/, route: "/future-radar", label: "Future Radar" },
    { re: /\b(open|go to|show|take me to)\b.*\b(graph|map|relationship)\b/, route: "/knowledge-graph", label: "Relationship Map" },
    { re: /\b(open|go to|show|take me to)\b.*\b(products?|launch)\b/, route: "/products", label: "Product Tracker" },
    { re: /\b(open|go to|show|take me to)\b.*\b(github|developer|repo)\b/, route: "/developers", label: "Developer Hub" },
    { re: /\b(open|go to|show|take me to)\b.*\b(companies|labs)\b/, route: "/companies", label: "Companies" },
    { re: /\b(open|go to|show|take me to)\b.*\b(agents?|monitor)\b/, route: "/agents", label: "Research Agents" },
    { re: /\b(open|go to|show|take me to)\b.*\b(watchlist|saved|bookmark)\b/, route: "/watchlists", label: "Watchlists" },
    { re: /\b(open|go to|show|take me to)\b.*\b(notification)\b/, route: "/notifications", label: "Alerts" },
    { re: /\b(open|go to|show|take me to)\b.*\b(settings?|keys?|api key)\b/, route: "/settings", label: "Settings" },
    { re: /\b(open|go to|show|take me to)\b.*\b(admin|console)\b/, route: "/admin", label: "Admin Console" },
    { re: /\b(open|go to|show|take me to)\b.*\b(research)\b/, route: "/research", label: "Research Engine" },
    { re: /\b(open|go to|show|take me to)\b.*\b(home|dashboard|overview)\b/, route: "/", label: "Overview" },
  ];

  for (const r of routeMap) {
    if (r.re.test(lower)) {
      return {
        action: { type: "navigate", target: r.route },
        expression: "walking",
        quickReply: `Sure, opening ${r.label} for you.`,
      };
    }
  }

  return { action: { type: "none" }, expression: "talking" };
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);

  const parsed = assistantSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Please provide a valid message.", 400);

  const { message, currentPath, history } = parsed.data;
  const det = detectDeterministicAction(message);

  // Instant friendly conversational reply for simple greetings
  if (isGreeting(message)) {
    return NextResponse.json({
      reply:
        "Hey! I'm doing great and listening. Tell me what you want to check — like the latest news on OpenAI, Claude, NVIDIA, Gemini, or Groq — or ask me to open any page!",
      expression: "happy",
      action: { type: "none" },
      provider: "greeting",
      model: null,
      sources: [],
    });
  }

  // Pull grounded context focused on user's question (fallback to latest headlines if asking generally for "latest news")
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

  const [matchedArticles, latestArticles, models, changes, risks] = await Promise.all([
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
          take: 8,
          select: { title: true, summary: true, sourceName: true, publishedAt: true, canonicalUrl: true },
        })
      : Promise.resolve([]),
    prisma.article.findMany({
      where: { isDuplicateOf: null },
      orderBy: { publishedAt: "desc" },
      take: 6,
      select: { title: true, summary: true, sourceName: true, publishedAt: true, canonicalUrl: true },
    }),
    prisma.aIModel.findMany({
      where:
        keywords.length > 0
          ? {
              OR: keywords.flatMap((k) => [
                { name: { contains: k } },
                { provider: { contains: k } },
              ]),
            }
          : undefined,
      orderBy: { releasedAt: "desc" },
      take: 5,
      select: { name: true, provider: true, contextWindow: true, inputPricePerM: true, hasFreeTier: true },
    }),
    prisma.historicalChange.findMany({
      orderBy: { detectedAt: "desc" },
      take: 4,
      select: { entityName: true, field: true, previousValue: true, newValue: true },
    }),
    prisma.riskAlert.findMany({
      orderBy: { publishedAt: "desc" },
      take: 4,
      select: { title: true, severity: true, sourceName: true },
    }),
  ]);

  const articles = matchedArticles.length > 0 ? matchedArticles : latestArticles;

  const contextLines = [
    ...articles.map(
      (a) => `[NEWS ${a.publishedAt.toISOString().slice(0, 10)}] (${a.sourceName}) ${a.title}: ${a.summary.slice(0, 200)}`
    ),
    ...models.map(
      (m) => `[MODEL] ${m.name} by ${m.provider} — ctx:${m.contextWindow ?? "N/A"}, in:$${m.inputPricePerM ?? "N/A"}/1M, free:${m.hasFreeTier}`
    ),
    ...changes.map(
      (c) => `[CHANGE] ${c.entityName} ${c.field}: ${c.previousValue ?? "N/A"} -> ${c.newValue ?? "N/A"}`
    ),
    ...risks.map((r) => `[RISK ${r.severity}] (${r.sourceName}) ${r.title}`),
  ].join("\n");

  const systemPrompt = `You are TechBot, a warm, natural, human-sounding voice assistant inside TECH WATCH.
You are NOT a dry search engine or chat bot — speak naturally like a smart friend having a real voice conversation!
RULES:
1. Reply in the EXACT SAME LANGUAGE the user spoke (English, Telugu, Hindi, Tamil, etc.).
2. Keep replies natural, conversational, and concise for speaking aloud (2-3 smooth sentences, no markdown bullets, no asterisks, no robot jargon).
3. Use the collected TECH WATCH intelligence below to answer questions about OpenAI (Sam Altman, safety, labs), Claude/Anthropic, NVIDIA, Google Gemini, Groq, AI safety, rumors, or latest news. Mention predictions clearly as your best guess/prediction when asked.
4. You control ONLY inside TECH WATCH. Available routes: ${ALLOWED_ROUTES.join(", ")}. Current page: ${currentPath}.
Return ONLY valid JSON:
{"reply":"natural spoken response","expression":"happy|thinking|talking|warning|walking","action":{"type":"navigate|scroll|theme|search|none","target":"optional route, dark/light, up/down/top, or search query"}}`;

  const historyText = history
    .slice(-6)
    .map((h) => `${h.role === "user" ? "User" : "TechBot"}: ${h.content}`)
    .join("\n");

  const llm = await generateWithKeyPool({
    system: systemPrompt,
    user: `${historyText ? `Conversation so far:\n${historyText}\n\n` : ""}Latest TECH WATCH intelligence:\n${contextLines || "No articles collected yet."}\n\nUser just said: ${message}`,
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

      let safeAction: AssistantAction = det.action.type !== "none" ? det.action : { type: "none" };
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
        : det.expression;

      return NextResponse.json({
        reply: (obj.reply || det.quickReply || "Got it!").replace(/[*#`]/g, ""),
        expression: validExpr,
        action: safeAction,
        provider: llm.provider,
        model: llm.model,
        sources: articles.slice(0, 3).map((a) => ({
          title: a.title,
          url: a.canonicalUrl,
          source: a.sourceName,
        })),
      });
    } catch {
      return NextResponse.json({
        reply: llm.text.replace(/[*#`]/g, "").slice(0, 420),
        expression: det.expression,
        action: det.action,
        provider: llm.provider,
        model: llm.model,
        sources: articles.slice(0, 3).map((a) => ({
          title: a.title,
          url: a.canonicalUrl,
          source: a.sourceName,
        })),
      });
    }
  }

  // Natural conversational fallback using REAL collected headlines (never robotic!)
  const fallbackReply =
    det.quickReply ||
    (articles.length > 0
      ? `Here's the latest I found in TECH WATCH. ${articles
          .slice(0, 2)
          .map((a) => `${a.title}, from ${a.sourceName}`)
          .join(". Also, ")}. Want me to open the news page so you can see more?`
      : "I'm here and listening! Try asking me for the latest news on OpenAI, Claude, NVIDIA, Gemini, or Groq, or tell me which page to open.");

  return NextResponse.json({
    reply: fallbackReply,
    expression: det.expression,
    action: det.action,
    provider: "local-voice",
    model: null,
    sources: articles.slice(0, 3).map((a) => ({
      title: a.title,
      url: a.canonicalUrl,
      source: a.sourceName,
    })),
  });
}

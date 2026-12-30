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
      quickReply: "Switched TECH WATCH to light mode!",
    };
  }
  if (/\b(dark mode|night mode)\b/.test(lower)) {
    return {
      action: { type: "theme", target: "dark" },
      expression: "happy",
      quickReply: "Switched TECH WATCH to dark mode!",
    };
  }
  if (/\bscroll down\b|\bgo down\b|\bnext section\b/.test(lower)) {
    return {
      action: { type: "scroll", target: "down" },
      expression: "walking",
      quickReply: "Scrolling down for you!",
    };
  }
  if (/\bscroll up\b|\bgo up\b|\bback to top\b/.test(lower)) {
    return {
      action: { type: "scroll", target: "top" },
      expression: "walking",
      quickReply: "Heading back to the top!",
    };
  }

  const routeMap: Array<{ re: RegExp; route: string; label: string }> = [
    { re: /\b(open|go to|show|take me to)\b.*\b(openai|sam altman|chatgpt)\b/, route: "/companies/openai", label: "OpenAI profile" },
    { re: /\b(open|go to|show|take me to)\b.*\b(claude|anthropic)\b/, route: "/companies/anthropic", label: "Anthropic / Claude profile" },
    { re: /\b(open|go to|show|take me to)\b.*\b(nvidia|cuda|blackwell)\b/, route: "/companies/nvidia", label: "NVIDIA profile" },
    { re: /\b(open|go to|show|take me to)\b.*\b(gemini|google|deepmind)\b/, route: "/companies/google", label: "Google Gemini profile" },
    { re: /\b(open|go to|show|take me to)\b.*\b(groq|lpu)\b/, route: "/companies/groq", label: "Groq profile" },
    { re: /\b(open|go to|show|take me to)\b.*\b(models?|ai centre|ai center|compare)\b/, route: "/ai-centre", label: "AI Intelligence Centre" },
    { re: /\b(open|go to|show|take me to)\b.*\b(news|feed|articles)\b/, route: "/news", label: "Tech News Centre" },
    { re: /\b(open|go to|show|take me to)\b.*\b(risk|security|cve|alert)\b/, route: "/risk-radar", label: "Risk Radar" },
    { re: /\b(open|go to|show|take me to)\b.*\b(evolution|changes?|what changed)\b/, route: "/evolution", label: "Evolution Tracker" },
    { re: /\b(open|go to|show|take me to)\b.*\b(radar|future|trends?)\b/, route: "/future-radar", label: "Future Radar" },
    { re: /\b(open|go to|show|take me to)\b.*\b(graph|map|relationship)\b/, route: "/knowledge-graph", label: "Relationship Map" },
    { re: /\b(open|go to|show|take me to)\b.*\b(products?|launch)\b/, route: "/products", label: "Product Tracker" },
    { re: /\b(open|go to|show|take me to)\b.*\b(github|developer|repo)\b/, route: "/developers", label: "Developer Hub" },
    { re: /\b(open|go to|show|take me to)\b.*\b(companies|labs)\b/, route: "/companies", label: "Companies Tracker" },
    { re: /\b(open|go to|show|take me to)\b.*\b(agents?|monitor)\b/, route: "/agents", label: "Research Agents" },
    { re: /\b(open|go to|show|take me to)\b.*\b(watchlist|saved|bookmark)\b/, route: "/watchlists", label: "Watchlists & Saved" },
    { re: /\b(open|go to|show|take me to)\b.*\b(notification)\b/, route: "/notifications", label: "Notifications" },
    { re: /\b(open|go to|show|take me to)\b.*\b(settings?|keys?|api key)\b/, route: "/settings", label: "Settings" },
    { re: /\b(open|go to|show|take me to)\b.*\b(admin|console)\b/, route: "/admin", label: "Admin Console" },
    { re: /\b(open|go to|show|take me to)\b.*\b(home|dashboard|overview)\b/, route: "/", label: "Overview Dashboard" },
  ];

  for (const r of routeMap) {
    if (r.re.test(lower)) {
      return {
        action: { type: "navigate", target: r.route },
        expression: "walking",
        quickReply: `Opening ${r.label} for you!`,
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

  // Pull grounded context focused on the user's question + core AI labs
  const stopWords = new Set(["the", "and", "for", "that", "this", "with", "about", "what", "when", "where", "who", "how", "open", "show", "tell", "give", "can", "you", "please", "from", "into"]);
  const keywords = message
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w))
    .slice(0, 6);

  const [articles, models, changes, risks] = await Promise.all([
    prisma.article.findMany({
      where: {
        isDuplicateOf: null,
        ...(keywords.length > 0
          ? {
              OR: keywords.flatMap((k) => [
                { title: { contains: k } },
                { summary: { contains: k } },
              ]),
            }
          : {}),
      },
      orderBy: { publishedAt: "desc" },
      take: 8,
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
      take: 6,
      select: { name: true, provider: true, contextWindow: true, inputPricePerM: true, hasFreeTier: true },
    }),
    prisma.historicalChange.findMany({
      orderBy: { detectedAt: "desc" },
      take: 5,
      select: { entityName: true, field: true, previousValue: true, newValue: true, detectedAt: true },
    }),
    prisma.riskAlert.findMany({
      orderBy: { publishedAt: "desc" },
      take: 4,
      select: { title: true, severity: true, sourceName: true },
    }),
  ]);

  const contextLines = [
    ...articles.map(
      (a) => `[NEWS ${a.publishedAt.toISOString().slice(0, 10)}] (${a.sourceName}) ${a.title}: ${a.summary.slice(0, 220)}`
    ),
    ...models.map(
      (m) => `[MODEL] ${m.name} by ${m.provider} — ctx:${m.contextWindow ?? "N/A"}, in:$${m.inputPricePerM ?? "N/A"}/1M, free:${m.hasFreeTier}`
    ),
    ...changes.map(
      (c) => `[CHANGE] ${c.entityName} ${c.field}: ${c.previousValue ?? "N/A"} -> ${c.newValue ?? "N/A"}`
    ),
    ...risks.map((r) => `[RISK ${r.severity}] (${r.sourceName}) ${r.title}`),
  ].join("\n");

  const systemPrompt = `You are TechBot, the friendly voice-controlled AI robot assistant inside TECH WATCH.
CORE RULES:
1. Reply in the EXACT SAME LANGUAGE the user used (English, Telugu, Hindi, Tamil, etc.).
2. Keep replies concise and natural for spoken voice (2-4 sentences max unless user asks for full detail).
3. Prioritize deep, accurate facts about OpenAI (Sam Altman, safety, labs), Claude/Anthropic, NVIDIA, Google Gemini, Groq, and AI overall — including controversies, rumors, safety debates, and removed features — clearly separating verified facts from rumors or predictions.
4. When the user asks "what happens next" or asks for a prediction, clearly state it as a "Prediction / Hypothesis" based on collected signals.
5. You can control ONLY inside the TECH WATCH app (never external sites).
Available internal routes: ${ALLOWED_ROUTES.join(", ")}.
Current page: ${currentPath}.

Return ONLY valid JSON:
{
  "reply": "spoken answer in the user's language",
  "expression": "happy" | "thinking" | "talking" | "warning" | "walking",
  "action": { "type": "navigate" | "scroll" | "theme" | "search" | "none", "target": "optional route, dark/light, up/down/top, or search query" }
}`;

  const historyText = history
    .slice(-6)
    .map((h) => `${h.role === "user" ? "User" : "TechBot"}: ${h.content}`)
    .join("\n");

  const llm = await generateWithKeyPool({
    system: systemPrompt,
    user: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ""}Collected TECH WATCH intelligence:\n${contextLines || "No matching records yet."}\n\nUser message: ${message}`,
    jsonMode: true,
  });

  if (llm?.text) {
    try {
      const cleaned = llm.text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const obj = JSON.parse(cleaned) as {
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
        reply: obj.reply || det.quickReply || "I'm on it!",
        expression: validExpr,
        action: safeAction,
        provider: llm.provider,
        model: llm.model,
        sources: articles.slice(0, 4).map((a) => ({
          title: a.title,
          url: a.canonicalUrl,
          source: a.sourceName,
        })),
      });
    } catch {
      return NextResponse.json({
        reply: llm.text.slice(0, 600),
        expression: det.expression,
        action: det.action,
        provider: llm.provider,
        model: llm.model,
        sources: articles.slice(0, 4).map((a) => ({
          title: a.title,
          url: a.canonicalUrl,
          source: a.sourceName,
        })),
      });
    }
  }

  // Honest fallback when no AI key is available
  const fallbackReply =
    det.quickReply ||
    (articles.length > 0
      ? `I found ${articles.length} matching updates in TECH WATCH. Top headline: "${articles[0].title}" from ${articles[0].sourceName}. Add an AI key in Settings for full voice conversation & predictions.`
      : `I couldn't find matching records yet for "${message}". Try saying "open AI models", "open OpenAI", or "run ingestion" — and add an AI key in Settings for full voice replies.`);

  return NextResponse.json({
    reply: fallbackReply,
    expression: det.expression,
    action: det.action,
    provider: "deterministic",
    model: null,
    sources: articles.slice(0, 4).map((a) => ({
      title: a.title,
      url: a.canonicalUrl,
      source: a.sourceName,
    })),
  });
}

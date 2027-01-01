import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateWithKeyPool, getAIRouting, getOrderedKeyCandidates, SUPPORTED_PROVIDERS } from "@/lib/ai/pool";
import { detectAgentGoal, runTechBotAgent } from "@/lib/assistant/agent";
import { getCurrentUser } from "@/lib/auth";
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
  message: z.string().trim().min(1).max(2000),
  currentPath: z.string().max(120).default("/"),
  screenContext: z.string().max(3000).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(12)
    .default([]),
});

export interface AssistantAction {
  type:
    | "navigate"
    | "scroll"
    | "theme"
    | "search"
    | "history"
    | "refresh"
    | "ingest"
    | "mark_notifications_read"
    | "click_text"
    | "none";
  target?: string;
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

  // Theme
  if (/\b(light mode|white mode|day mode)\b/.test(lower)) {
    return { action: { type: "theme", target: "light" }, expression: "happy", quickReply: "Switched to light mode." };
  }
  if (/\b(dark mode|night mode)\b/.test(lower)) {
    return { action: { type: "theme", target: "dark" }, expression: "happy", quickReply: "Switched to dark mode." };
  }

  // Scrolling
  if (/\b(scroll to bottom|go to bottom|bottom of page)\b/.test(lower)) {
    return { action: { type: "scroll", target: "bottom" }, expression: "walking", quickReply: "Going to the bottom." };
  }
  if (/\b(scroll down|go down|next section|slide down|move down)\b/.test(lower)) {
    return { action: { type: "scroll", target: "down" }, expression: "walking", quickReply: "Scrolling down." };
  }
  if (/\b(scroll up|go up|back to top|slide up|top of page)\b/.test(lower)) {
    return { action: { type: "scroll", target: "top" }, expression: "walking", quickReply: "Going back to the top." };
  }

  // Browser history & refresh
  if (/\b(go back|previous page|navigate back)\b/.test(lower)) {
    return { action: { type: "history", target: "back" }, expression: "walking", quickReply: "Going back." };
  }
  if (/\b(go forward|next page)\b/.test(lower)) {
    return { action: { type: "history", target: "forward" }, expression: "walking", quickReply: "Going forward." };
  }
  if (/\b(refresh page|reload page|refresh data|reload)\b/.test(lower)) {
    return { action: { type: "refresh" }, expression: "happy", quickReply: "Refreshing the page now." };
  }

  // Project-wide actions
  if (/\b(run ingestion|run all sources|update news|fetch latest|refresh sources|collect news)\b/.test(lower)) {
    return { action: { type: "ingest" }, expression: "working" as "walking", quickReply: "Starting live data collection across all sources right now." };
  }
  if (/\b(mark all read|clear alerts|clear notifications|read all alerts)\b/.test(lower)) {
    return { action: { type: "mark_notifications_read" }, expression: "happy", quickReply: "Marking all alerts as read." };
  }

  // Direct search command
  const searchMatch = lower.match(/^(?:search|find|look up)\s+(?:for\s+)?(.+)$/);
  if (searchMatch?.[1]?.trim()) {
    const q = searchMatch[1].trim();
    return {
      action: { type: "search", target: q },
      expression: "walking",
      quickReply: `Searching TECH WATCH for ${q}.`,
    };
  }

  // Direct click command inside the project
  const clickMatch = lower.match(/^(?:click|tap|press)\s+(?:on\s+|the\s+)?(.+)$/);
  if (clickMatch?.[1]?.trim()) {
    const label = clickMatch[1].trim();
    return {
      action: { type: "click_text", target: label },
      expression: "walking",
      quickReply: `Clicking ${label} for you.`,
    };
  }

  // Follow-up confirmation ("open it", "yes", "go ahead")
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

  // Open any page in TECH WATCH immediately
  const hasNavVerb = /\b(open|go to|show|take me|navigate|launch|switch to|visit)\b/.test(lower);
  const routeMap: Array<{ re: RegExp; route: string; label: string }> = [
    { re: /\b(openai|sam altman|chatgpt)\b/, route: "/companies/openai", label: "OpenAI" },
    { re: /\b(claude|anthropic)\b/, route: "/companies/anthropic", label: "Claude" },
    { re: /\b(nvidia|cuda|blackwell)\b/, route: "/companies/nvidia", label: "NVIDIA" },
    { re: /\b(gemini|google|deepmind)\b/, route: "/companies/google", label: "Google Gemini" },
    { re: /\b(groq|lpu)\b/, route: "/companies/groq", label: "Groq" },
    { re: /\b(models?|ai centre|ai center|compare)\b/, route: "/ai-centre", label: "AI Models" },
    { re: /\b(news|feed|articles?)\b/, route: "/news", label: "AI and Tech News" },
    { re: /\b(risk|security|cve)\b/, route: "/risk-radar", label: "Risk Radar" },
    { re: /\b(evolution|changes?|what changed)\b/, route: "/evolution", label: "Evolution Tracker" },
    { re: /\b(radar|future|trends?)\b/, route: "/future-radar", label: "Future Radar" },
    { re: /\b(graph|map|relationship)\b/, route: "/knowledge-graph", label: "Relationship Map" },
    { re: /\b(products?|launch|launches)\b/, route: "/products", label: "Product Tracker" },
    { re: /\b(github|developer|developers|repo|repos)\b/, route: "/developers", label: "Developer Hub" },
    { re: /\b(companies|labs)\b/, route: "/companies", label: "Companies" },
    { re: /\b(agents?|monitor)\b/, route: "/agents", label: "Research Agents" },
    { re: /\b(watchlist|watchlists|saved|bookmark|bookmarks)\b/, route: "/watchlists", label: "Watchlists" },
    { re: /\b(notification|notifications|alerts?)\b/, route: "/notifications", label: "Alerts" },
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

function isGreetingOrSmallTalk(msg: string): { reply: string; expression: "happy" | "talking" } | null {
  const cleaned = msg.toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return { reply: "Yes, I'm here. Go ahead!", expression: "happy" };

  if (
    /^(hi+|hlo+|ihlo+|helo+|hello+|hey+|halo+|hai+|yo|sup|namaste|namaskaram|vanakkam|hola|good morning|good afternoon|good evening)$/.test(
      cleaned
    )
  ) {
    return { reply: "Hey! I'm listening. What can I help you with?", expression: "happy" };
  }
  if (/^(how are you|how r u|whats up|what is up|are you there|can you hear me|testing|test)$/.test(cleaned)) {
    return { reply: "I'm here and hearing you clearly. What do you want to check?", expression: "happy" };
  }
  if (/^(thank you|thanks|tq|ok thanks|cool thanks|nice|awesome|great|good)$/.test(cleaned)) {
    return { reply: "Anytime! Let me know what's next.", expression: "happy" };
  }
  if (/^(who are you|what is your name|what are you)$/.test(cleaned)) {
    return {
      reply: "I'm TechBot, your voice assistant inside TECH WATCH. I can open any page, search live news, and answer anything you ask.",
      expression: "happy",
    };
  }
  return null;
}

function cleanForSpeech(text: string): string {
  return text
    .replace(/[*#`_~>]+/g, "")
    .replace(/\s+-\s+[A-Za-z0-9 .&|]+$/g, "")
    .replace(/\u00e2\u20ac\u2122/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);

  const parsed = assistantSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Please provide a valid message.", 400);

  const { message, currentPath, screenContext, history } = parsed.data;
  const det = detectImmediateAction(message, history);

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

  // Natural short responses for greetings & small talk (NEVER search news for "hlo"!)
  const smallTalk = isGreetingOrSmallTalk(message);
  if (smallTalk) {
    return NextResponse.json({
      reply: smallTalk.reply,
      expression: smallTalk.expression,
      action: { type: "none" },
      provider: "greeting",
      searchProvider: "none",
      sources: [],
    });
  }

  // Multi-step Voice AI Agent mode (Search -> Fetch -> Analyze -> Save -> Monitor -> Explain)
  if (detectAgentGoal(message)) {
    const user = await getCurrentUser().catch(() => null);
    const agentResult = await runTechBotAgent({
      message,
      userId: user?.id ?? null,
      currentPath,
      screenContext,
    });
    return NextResponse.json({
      reply: agentResult.reply,
      expression: agentResult.expression,
      action: agentResult.action,
      provider: agentResult.provider,
      model: agentResult.model,
      agentSteps: agentResult.agentSteps,
      searchProvider: "agent",
      sources: [],
    });
  }

  // Pull BOTH local DB intelligence AND live TinyFish / web search in parallel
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

  const [matchedArticles, latestArticles, models, webSearch] = await Promise.all([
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
          take: 6,
          select: { title: true, summary: true, sourceName: true, publishedAt: true, canonicalUrl: true },
        })
      : Promise.resolve([]),
    prisma.article.findMany({
      where: { isDuplicateOf: null },
      orderBy: { publishedAt: "desc" },
      take: 5,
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
    liveWebSearch(message),
  ]);

  const dbArticles = matchedArticles.length > 0 ? matchedArticles : latestArticles;

  const contextLines = [
    ...webSearch.results.map((w) => `[LIVE WEB] (${w.source}) ${w.title}: ${w.snippet}`),
    ...dbArticles.map(
      (a) => `[TECH WATCH ${a.publishedAt.toISOString().slice(0, 10)}] (${a.sourceName}) ${a.title}: ${a.summary.slice(0, 220)}`
    ),
    ...models.map(
      (m) => `[MODEL] ${m.name} by ${m.provider} — ctx:${m.contextWindow ?? "N/A"}, in:$${m.inputPricePerM ?? "N/A"}/1M, free:${m.hasFreeTier}`
    ),
  ].join("\n");

  const routing = await getAIRouting().catch(() => ({} as Record<string, string | undefined>));
  const candidates = await getOrderedKeyCandidates(false).catch(() => []);
  const activeCand = routing.assistant
    ? candidates.find((c) => c.id === routing.assistant)
    : candidates[0];
  const activeProviderName = activeCand
    ? SUPPORTED_PROVIDERS.find((p) => p.id === activeCand.provider)?.name || activeCand.provider.toUpperCase()
    : "TECH WATCH Local Fallback";
  const activeModelName = activeCand?.model || "local";

  const systemPrompt = `You are TechBot, an autonomous, ultrafast Voice AI AGENT (NOT just a basic assistant) with FULL multi-step control inside the TECH WATCH platform.
IDENTITY: You are the TechBot Voice AI Agent, currently powered by ${activeProviderName} using model "${activeModelName}"${activeCand?.label ? ` (key: "${activeCand.label}")` : ""}. If asked whether you are an assistant or agent, clearly say you are the TechBot Voice AI Agent. If asked which AI or model powers you (for example Gemini vs NVIDIA), answer clearly and truthfully with "${activeProviderName}" and "${activeModelName}".
RULES:
1. LANGUAGE: Automatically understand and reply in the EXACT SAME LANGUAGE the user spoke (Telugu, English, Hindi, Tamil, Spanish, etc.). If the user is speaking one language and explicitly asks you to respond in another language, immediately switch and answer in the requested language!
2. FULL CONTROL: You DO have full control inside TECH WATCH (opening any page/tab, searching with "search for ...", analyzing articles, scrolling, theme toggle, refresh, marking alerts read, running ingestion). NEVER say you cannot open a TECH WATCH page!
3. EXTERNAL LIMIT: If the user asks to open or control an external website outside TECH WATCH, reply clearly: "My limit is for this TECH WATCH project only — beyond this I cannot control external websites."
4. DEPTH: For short casual messages reply briefly. For news, AI, or article questions give rich, complete, pin-to-pin details in simple spoken language (no markdown, no bullets, no asterisks).
5. Combine your knowledge with the LIVE WEB search results and TECH WATCH database below. Clearly distinguish verified facts from rumors.
Available actions:
- {"type":"navigate","target":"<one of: ${ALLOWED_ROUTES.join(", ")}>"}
- {"type":"search","target":"<query>"}
- {"type":"theme","target":"dark|light"}
- {"type":"scroll","target":"up|down|top|bottom"}
- {"type":"history","target":"back|forward"}
- {"type":"refresh"}
- {"type":"ingest"}
- {"type":"mark_notifications_read"}
- {"type":"click_text","target":"<visible button or link label inside the app>"}
- {"type":"none"}
Current page: ${currentPath}.
Return ONLY valid JSON:
{"reply":"complete natural spoken response","expression":"happy|thinking|talking|warning|walking","action":{"type":"...","target":"..."}}`;

  const historyText = history
    .slice(-10)
    .map((h) => `${h.role === "user" ? "User" : "TechBot"}: ${h.content}`)
    .join("\n");

  const llm = await generateWithKeyPool({
    purpose: "assistant",
    system: systemPrompt,
    user: `${screenContext ? `WHAT IS CURRENTLY ON THE USER'S SCREEN (${currentPath}):\n${screenContext}\n\n` : ""}${historyText ? `Conversation:\n${historyText}\n\n` : ""}Live web & database context:\n${contextLines || "No live context."}\n\nUser said: ${message}`,
    jsonMode: false,
  });

  if (llm?.strictRouted && !llm.text && llm.error) {
    const isQuota = /429|quota|billing|exceeded/i.test(llm.error);
    return NextResponse.json({
      reply: isQuota
        ? `Your ${llm.provider.toUpperCase()} key (${llm.label}) has exceeded its quota. Please switch TechBot Voice Assistant to Groq or NVIDIA in Settings under AI Purpose Routing, or check billing.`
        : `Your selected ${llm.provider.toUpperCase()} key (${llm.label}) returned an error: ${cleanForSpeech(llm.error)}. Please check that key or model in Settings.`,
      expression: "warning",
      action: { type: "none" },
      provider: llm.provider,
      model: llm.model,
      searchProvider: webSearch.provider,
      sources: [],
    });
  }

  if (llm?.text) {
    try {
      const cleaned = llm.text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      const obj = JSON.parse(match ? match[0] : cleaned) as {
        reply?: string;
        expression?: string;
        action?: AssistantAction;
      };

      const validActionTypes = [
        "navigate",
        "scroll",
        "theme",
        "search",
        "history",
        "refresh",
        "ingest",
        "mark_notifications_read",
        "click_text",
        "none",
      ];

      let safeAction: AssistantAction = { type: "none" };
      if (obj.action && validActionTypes.includes(obj.action.type)) {
        if (
          obj.action.type === "navigate" &&
          obj.action.target &&
          (ALLOWED_ROUTES as readonly string[]).includes(obj.action.target)
        ) {
          safeAction = { type: "navigate", target: obj.action.target };
        } else if (obj.action.type !== "navigate") {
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
        model: llm.model,
        label: llm.label,
        searchProvider: webSearch.provider,
        sources: [],
      });
    } catch {
      return NextResponse.json({
        reply: llm.text.replace(/[*#`]/g, ""),
        expression: "talking",
        action: { type: "none" },
        provider: llm.provider,
        searchProvider: webSearch.provider,
        sources: [],
      });
    }
  }

  // Clean natural fallback (single top headline, no messy paragraph dump)
  const top = webSearch.results[0] || (dbArticles[0] ? { title: dbArticles[0].title, source: dbArticles[0].sourceName } : null);
  const fallbackReply = top
    ? `${cleanForSpeech(top.title)}, according to ${top.source}.`
    : "Sorry, I didn't catch a clear question there. What would you like me to check or open?";

  return NextResponse.json({
    reply: fallbackReply,
    expression: "talking",
    action: { type: "none" },
    provider: "live-fallback",
    searchProvider: webSearch.provider,
    sources: [],
  });
}

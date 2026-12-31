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

const PAGE_ALIASES: Array<{ path: string; patterns: RegExp[] }> = [
  { path: "/", patterns: [/\b(home|overview|dashboard|main page)\b/i] },
  { path: "/ai-centre", patterns: [/\b(ai\s*models?|ai\s*cent(er|re)|models? page)\b/i] },
  { path: "/news", patterns: [/\b(news|articles?|tech news|headlines?)\b/i] },
  { path: "/products", patterns: [/\b(products?|launches?|product tracker)\b/i] },
  { path: "/developers", patterns: [/\b(developers?|developer hub|github|repos?|repositories)\b/i] },
  { path: "/companies", patterns: [/\b(compan(y|ies)|openai page|anthropic page|nvidia page)\b/i] },
  { path: "/future-radar", patterns: [/\b(future radar|emerging|trends?)\b/i] },
  { path: "/knowledge-graph", patterns: [/\b(knowledge graph|relationship map|graph)\b/i] },
  { path: "/evolution", patterns: [/\b(evolution|evolution tracker|changes? tracker|history tracker)\b/i] },
  { path: "/risk-radar", patterns: [/\b(risk radar|risks?|security|vulnerabilit(y|ies)|cves?)\b/i] },
  { path: "/opportunities", patterns: [/\b(opportunit(y|ies)|ideas?)\b/i] },
  { path: "/research", patterns: [/\b(research engine|research page|research tab)\b/i] },
  { path: "/agents", patterns: [/\b(agents?|research agents?)\b/i] },
  { path: "/watchlists", patterns: [/\b(watchlists?|saved|bookmarks?)\b/i] },
  { path: "/notifications", patterns: [/\b(notifications?|alerts?)\b/i] },
  { path: "/search", patterns: [/\b(search page|global search)\b/i] },
  { path: "/settings", patterns: [/\b(settings?|preferences?|api keys?)\b/i] },
  { path: "/admin", patterns: [/\b(admin|admin console|system health)\b/i] },
];

/**
 * Deterministic instant project-control parser.
 * Ensures commands like "open news", "search for OpenAI", "analyze this",
 * "dark mode", "scroll down", and "go back" execute immediately in BOTH
 * Gemini Live WebSocket mode and REST mode.
 */
export function detectInstantCommand(raw: string): AssistantAction | null {
  const text = raw.trim();
  if (!text) return null;

  // Theme switches
  if (/\b(dark\s*(mode|theme)|switch to dark)\b/i.test(text)) {
    return { type: "theme", target: "dark" };
  }
  if (/\b(light\s*(mode|theme)|switch to light)\b/i.test(text)) {
    return { type: "theme", target: "light" };
  }

  // Scrolling
  if (/\bscroll\s*(to\s*the\s*)?top\b/i.test(text)) return { type: "scroll", target: "top" };
  if (/\bscroll\s*(to\s*the\s*)?bottom\b/i.test(text)) return { type: "scroll", target: "bottom" };
  if (/\bscroll\s*up\b/i.test(text)) return { type: "scroll", target: "up" };
  if (/\bscroll\s*down\b/i.test(text)) return { type: "scroll", target: "down" };

  // Browser history & refresh
  if (/\b(go\s*back|previous\s*page)\b/i.test(text)) return { type: "history", target: "back" };
  if (/\b(go\s*forward|next\s*page)\b/i.test(text)) return { type: "history", target: "forward" };
  if (/\b(refresh|reload)\s*(this|the)?\s*(page|screen)?\b/i.test(text)) return { type: "refresh" };

  // Notifications & ingestion
  if (/\bmark\s*(all\s*)?(alerts?|notifications?)\s*(as\s*)?read\b/i.test(text)) {
    return { type: "mark_notifications_read" };
  }
  if (/\b(run|start)\s*(live\s*)?ingestion\b/i.test(text)) {
    return { type: "ingest" };
  }

  // Search for <topic>
  const searchMatch = text.match(/\b(?:search(?:\s+for)?|find(?:\s+news\s+about)?|look\s+up)\s+(.{2,80})/i);
  if (searchMatch?.[1] && !/^(page|tab)$/i.test(searchMatch[1].trim())) {
    const cleaned = searchMatch[1]
      .replace(/\b(in\s+the\s+search\s+bar|in\s+this\s+project|please|now)\b/gi, "")
      .replace(/[.?!]+$/, "")
      .trim();
    if (cleaned.length >= 2) {
      return { type: "search", target: cleaned };
    }
  }

  // Trigger article analysis button when user asks to analyze current article
  if (/\b(analyze|analyse)\s+(this|the\s+article|it|that|this\s+news)\b/i.test(text) || /^run\s+analysis$/i.test(text)) {
    return { type: "click_text", target: "Run Analysis" };
  }

  // Open / navigate to any project tab/page
  if (/\b(open|go\s+to|show|navigate\s+to|take\s+me\s+to|switch\s+to)\b/i.test(text)) {
    for (const entry of PAGE_ALIASES) {
      if (entry.patterns.some((p) => p.test(text))) {
        return { type: "navigate", target: entry.path };
      }
    }
  }

  return null;
}

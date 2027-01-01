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
    | "switch_lang"
    | "stop_speaking"
    | "external_blocked"
    | "none";
  target?: string;
}

export interface InstantCommandResult {
  action: AssistantAction;
  /** Spoken immediately in <50ms so TechBot never falsely claims "I cannot do that". */
  confirmText: string;
}

const PAGE_ALIASES: Array<{ path: string; label: string; patterns: RegExp[] }> = [
  { path: "/", label: "Overview Dashboard", patterns: [/\b(home|overview|dashboard|main page)\b/i] },
  { path: "/ai-centre", label: "AI Models", patterns: [/\b(ai\s*models?|ai\s*cent(er|re)|models? page)\b/i] },
  { path: "/news", label: "Tech News", patterns: [/\b(news|articles?|tech news|headlines?)\b/i] },
  { path: "/products", label: "Products", patterns: [/\b(products?|launches?|product tracker)\b/i] },
  { path: "/developers", label: "Developer Hub", patterns: [/\b(developers?|developer hub|github|repos?|repositories)\b/i] },
  { path: "/companies", label: "Companies", patterns: [/\b(compan(y|ies)|openai page|anthropic page|nvidia page)\b/i] },
  { path: "/future-radar", label: "Future Radar", patterns: [/\b(future radar|emerging|trends?)\b/i] },
  { path: "/knowledge-graph", label: "Relationship Map", patterns: [/\b(knowledge graph|relationship map|graph)\b/i] },
  { path: "/evolution", label: "Evolution Tracker", patterns: [/\b(evolution|evolution tracker|changes? tracker|history tracker)\b/i] },
  { path: "/risk-radar", label: "Risk Radar", patterns: [/\b(risk radar|risks?|security|vulnerabilit(y|ies)|cves?)\b/i] },
  { path: "/opportunities", label: "Opportunities", patterns: [/\b(opportunit(y|ies)|ideas?)\b/i] },
  { path: "/research", label: "Research Engine", patterns: [/\b(research engine|research page|research tab)\b/i] },
  { path: "/agents", label: "Research Agents", patterns: [/\b(agents?|research agents?)\b/i] },
  { path: "/watchlists", label: "Saved News", patterns: [/\b(watchlists?|saved(\s+news|\s+articles?)?|bookmarks?)\b/i] },
  { path: "/notifications", label: "Alerts", patterns: [/\b(notifications?|alerts?)\b/i] },
  { path: "/search", label: "Global Search", patterns: [/\b(search page|global search)\b/i] },
  { path: "/settings", label: "Settings", patterns: [/\b(settings?|preferences?|api keys?)\b/i] },
  { path: "/admin", label: "Admin Console", patterns: [/\b(admin|admin console|system health)\b/i] },
];

const COMPANY_ALIASES: Array<{ slug: string; name: string; pattern: RegExp }> = [
  { slug: "openai", name: "OpenAI", pattern: /\bopen\s*ai\b/i },
  { slug: "anthropic", name: "Anthropic (Claude)", pattern: /\b(anthropic|claude)\b/i },
  { slug: "google", name: "Google", pattern: /\b(google|deepmind)\b/i },
  { slug: "nvidia", name: "NVIDIA", pattern: /\bnvidia\b/i },
  { slug: "microsoft", name: "Microsoft", pattern: /\bmicrosoft\b/i },
  { slug: "meta", name: "Meta", pattern: /\bmeta\b/i },
  { slug: "apple", name: "Apple", pattern: /\bapple\b/i },
  { slug: "amazon", name: "Amazon", pattern: /\b(amazon|aws)\b/i },
  { slug: "deepseek", name: "DeepSeek", pattern: /\bdeepseek\b/i },
  { slug: "cloudflare", name: "Cloudflare", pattern: /\bcloudflare\b/i },
  { slug: "huggingface", name: "Hugging Face", pattern: /\bhugging\s*face\b/i },
  { slug: "groq", name: "Groq", pattern: /\bgroq\b/i },
];

const EXTERNAL_SITE_RE =
  /\b(open|go\s+to|launch|visit)\s+(youtube|google|instagram|facebook|twitter|x\.com|reddit|whatsapp|amazon|flipkart|netflix|spotify|linkedin|chatgpt|claude\.ai|https?:\/\/\S+|[a-z0-9-]+\.(com|org|net|io|in))\b/i;

/**
 * Deterministic ultrafast project-control parser returning BOTH the action
 * and an accurate spoken confirmation.
 */
export function detectInstantCommandWithReply(raw: string): InstantCommandResult | null {
  const text = raw.trim();
  if (!text) return null;

  // Immediate stop-talking interrupt command -> switch straight to listening
  if (
    /^(?:hey\s+|ok\s+|please\s+)?(stop|stop\s+talking|stop\s+speaking|stop\s+now|wait|quiet|hold\s+on|be\s+quiet|hush|shut\s+up|ఆగు|ఆపండి)[.!?,\s]*$/i.test(
      text
    ) ||
    /\b(stop\s+talking|stop\s+speaking|stop\s+now)\b/i.test(text)
  ) {
    return {
      action: { type: "stop_speaking" },
      confirmText: "",
    };
  }

  // DOUBLE SAFETY LOCK: Never let 1-step instant commands hijack multi-step Agent goals
  // (e.g. "search for nvidia and nokia and analyze it and save it in saved news")
  if (detectAgentGoal(text)) {
    return null;
  }

  // Explicit voice-driven language switches (no manual button tap required)
  if (/\b(speak|talk|reply|respond|answer|listen)\s+in\s+telugu\b/i.test(text) || /^in\s+telugu$/i.test(text)) {
    return {
      action: { type: "switch_lang", target: "te-IN" },
      confirmText: "సరే, ఇకపై తెలుగులో మాట్లాడతాను.",
    };
  }
  if (/\b(speak|talk|reply|respond|answer|listen)\s+in\s+english\b/i.test(text) || /^in\s+english$/i.test(text)) {
    return {
      action: { type: "switch_lang", target: "en-IN" },
      confirmText: "Okay, I will respond in English now.",
    };
  }

  // Constant keyword: "search for <anything>"
  const searchForMatch = text.match(/\bsearch\s+for\s+(.{1,120})/i);
  if (searchForMatch?.[1]) {
    const query = searchForMatch[1]
      .replace(/\b(in\s+the\s+search\s+bar|in\s+this\s+project|please|now)\b/gi, "")
      .replace(/[.?!]+$/, "")
      .trim();
    if (query.length >= 1) {
      return {
        action: { type: "search", target: query },
        confirmText: `Searching for ${query}.`,
      };
    }
  }

  // Secondary search phrasing
  const searchMatch = text.match(/\b(?:find(?:\s+news\s+about)?|look\s+up)\s+(.{2,100})/i);
  if (searchMatch?.[1] && !/^(page|tab)$/i.test(searchMatch[1].trim())) {
    const query = searchMatch[1]
      .replace(/\b(in\s+the\s+search\s+bar|in\s+this\s+project|please|now)\b/gi, "")
      .replace(/[.?!]+$/, "")
      .trim();
    if (query.length >= 2) {
      return {
        action: { type: "search", target: query },
        confirmText: `Searching for ${query}.`,
      };
    }
  }

  // Block external websites politely with exact scope message
  if (EXTERNAL_SITE_RE.test(text) && !/\bgithub\b/i.test(text)) {
    return {
      action: { type: "external_blocked" },
      confirmText: "My limit is for this TECH WATCH project only. Beyond this project, I cannot control or open external websites.",
    };
  }

  // Theme switches
  if (/\b(dark\s*(mode|theme)|switch to dark)\b/i.test(text)) {
    return { action: { type: "theme", target: "dark" }, confirmText: "Switched to dark mode." };
  }
  if (/\b(light\s*(mode|theme)|switch to light)\b/i.test(text)) {
    return { action: { type: "theme", target: "light" }, confirmText: "Switched to light mode." };
  }

  // Scrolling
  if (/\bscroll\s*(to\s*the\s*)?top\b/i.test(text)) {
    return { action: { type: "scroll", target: "top" }, confirmText: "Scrolling to top." };
  }
  if (/\bscroll\s*(to\s*the\s*)?bottom\b/i.test(text)) {
    return { action: { type: "scroll", target: "bottom" }, confirmText: "Scrolling to bottom." };
  }
  if (/\bscroll\s*up\b/i.test(text)) {
    return { action: { type: "scroll", target: "up" }, confirmText: "Scrolling up." };
  }
  if (/\bscroll\s*down\b/i.test(text)) {
    return { action: { type: "scroll", target: "down" }, confirmText: "Scrolling down." };
  }

  // Browser history & refresh
  if (/\b(go\s*back|previous\s*page)\b/i.test(text)) {
    return { action: { type: "history", target: "back" }, confirmText: "Going back." };
  }
  if (/\b(go\s*forward|next\s*page)\b/i.test(text)) {
    return { action: { type: "history", target: "forward" }, confirmText: "Going forward." };
  }
  if (/\b(refresh|reload)\s*(this|the)?\s*(page|screen)?\b/i.test(text)) {
    return { action: { type: "refresh" }, confirmText: "Refreshing page." };
  }

  // Notifications & ingestion
  if (/\bmark\s*(all\s*)?(alerts?|notifications?)\s*(as\s*)?read\b/i.test(text)) {
    return {
      action: { type: "mark_notifications_read" },
      confirmText: "Marked all notifications as read.",
    };
  }
  if (/\b(run|start)\s*(live\s*)?ingestion\b/i.test(text)) {
    return { action: { type: "ingest" }, confirmText: "Running live ingestion now." };
  }

  // Trigger article analysis button quickly (works in modal, /news list, and /search TinyFish results)
  if (
    /\b(analyze|analyse)\s*(this|the\s+article|the\s+news|it|that|this\s+news|article)?\b/i.test(text) ||
    /^(analyze|analyse|run\s+analysis)$/i.test(text)
  ) {
    return {
      action: { type: "click_text", target: "__ANALYZE__" },
      confirmText: "Analyzing this article now.",
    };
  }

  // Read/listen to open analysis modal
  if (/\b(listen(\s+all)?|read\s+(this|it|the\s+analysis|aloud))\b/i.test(text)) {
    return {
      action: { type: "click_text", target: "Listen All" },
      confirmText: "Playing the full analysis.",
    };
  }

  // Close open modal/dialog
  if (/\b(close\s*(this|the)?\s*(modal|popup|dialog|article|window)?)\b/i.test(text)) {
    return {
      action: { type: "click_text", target: "__CLOSE_MODAL__" },
      confirmText: "Closing.",
    };
  }

  // Save/bookmark visible article
  if (/\b(save|bookmark)\s+(this|the\s+article|it|this\s+news)\b/i.test(text)) {
    return {
      action: { type: "click_text", target: "Save" },
      confirmText: "Saving to Saved News.",
    };
  }

  // STRICT RULE: "open <anything>" opens the matching page, company, or search inside TECH WATCH
  const openMatch = text.match(/^(?:please\s+)?(?:open|go\s+to|show|navigate\s+to|take\s+me\s+to|switch\s+to)\s+(.{1,120})/i);
  const inlineOpenMatch = text.match(/\b(?:open|go\s+to|show|navigate\s+to|take\s+me\s+to|switch\s+to)\b/i);

  if (inlineOpenMatch) {
    // 1. Check all project pages first
    for (const entry of PAGE_ALIASES) {
      if (entry.patterns.some((p) => p.test(text))) {
        return {
          action: { type: "navigate", target: entry.path },
          confirmText: `Opening ${entry.label}.`,
        };
      }
    }

    // 2. Check tracked AI companies (e.g. "open OpenAI", "open NVIDIA", "open Groq")
    if (openMatch?.[1]) {
      const targetPhrase = openMatch[1].replace(/[.?!]+$/, "").trim();
      for (const comp of COMPANY_ALIASES) {
        if (comp.pattern.test(targetPhrase)) {
          return {
            action: { type: "navigate", target: `/companies/${comp.slug}` },
            confirmText: `Opening ${comp.name}.`,
          };
        }
      }

      // 3. Fallback strict rule: "open <anything else inside project>" searches & opens it in TECH WATCH!
      const cleaned = targetPhrase
        .replace(/\b(tab|page|section|please|now|in\s+this\s+project|in\s+tech\s*watch)\b/gi, "")
        .replace(/[.?!]+$/, "")
        .trim();
      if (cleaned.length >= 2 && !/^(it|that|this)$/i.test(cleaned)) {
        return {
          action: { type: "search", target: cleaned },
          confirmText: `Opening results for ${cleaned}.`,
        };
      }
    }
  }

  return null;
}

export function detectInstantCommand(raw: string): AssistantAction | null {
  return detectInstantCommandWithReply(raw)?.action || null;
}

/**
 * Pure client-safe detector for multi-step TechBot Agent goals
 * (e.g. "find X, analyze it, and save it to Saved News", "open news and analyze",
 * "monitor Y daily", or any compound multi-action sentence with "and" / "then").
 */
export function detectAgentGoal(raw: string): boolean {
  const text = raw.trim();
  if (text.length < 12) return false;

  const hasMonitor =
    /\b(monitor|track|watch|keep\s+checking)\b.+\b(daily|weekly|hourly|automatically|agent|updates?|news|prices?|alerts?)\b/i.test(
      text
    );
  if (hasMonitor) return true;

  if (/\b(create|make|set\s*up|add)\s+(an?\s+)?(research\s+)?agent\b/i.test(text)) return true;

  const intents = [
    /\b(find|search|fetch|get\s+latest|look\s+up)\b/i.test(text),
    /\b(analyz|analyse|summariz|summarise|explain|break\s+down|read)\b/i.test(text),
    /\b(save|bookmark|store\s+in\s+saved)\b/i.test(text),
    /\b(open|go\s+to|show|navigate\s+to|take\s+me\s+to)\b/i.test(text),
    /\b(dark\s*mode|light\s*mode|scroll\s+(up|down|top|bottom)|refresh)\b/i.test(text),
    /\b(alert|notification|latest\s+alerts)\b/i.test(text),
  ].filter(Boolean).length;

  // Trigger agent mode whenever 2+ distinct intents appear in one request
  return intents >= 2;
}

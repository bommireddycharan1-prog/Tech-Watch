/**
 * Safe, SSRF-guarded article webpage text extractor.
 * When RSS feeds only store a 1-line stub (e.g. "Trending on Hacker News with 26 points"),
 * this fetches the real linked page so Analyze can read & explain the complete article
 * just like pasting the link into ChatGPT.
 */

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  // Block private IPv4 ranges
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    return true;
  }
  return false;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export async function fetchArticlePageText(rawUrl: string, maxChars = 28000): Promise<string> {
  if (!rawUrl) return "";

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return "";
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
  if (isBlockedHost(parsed.hostname)) return "";

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; TechWatchBot/1.0; +https://tech-watch-lwo7.onrender.com)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return "";
    const contentType = res.headers.get("content-type") || "";
    if (!/text\/html|text\/plain|application\/xhtml/i.test(contentType)) return "";

    const raw = await res.text();
    if (!raw) return "";

    // Prefer <article> or <main> body if available for cleaner reading
    const articleMatch = raw.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    const mainMatch = raw.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    const targetHtml = articleMatch?.[1] || mainMatch?.[1] || raw;

    // Extract meta description as helpful context prefix
    const metaDescMatch =
      raw.match(/<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']+)["']/i) ||
      raw.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name=["']description["']|property=["']og:description["'])/i);
    const metaDesc = metaDescMatch?.[1] ? decodeHtmlEntities(metaDescMatch[1].trim()) : "";

    const cleaned = decodeHtmlEntities(
      targetHtml
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
        .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
        .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
        .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, " ")
        .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, " ")
        .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, " ")
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<\/(?:p|div|li|h[1-6]|br|tr|section)>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    )
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const combined =
      metaDesc && !cleaned.slice(0, 400).includes(metaDesc.slice(0, 40))
        ? `${metaDesc}\n\n${cleaned}`
        : cleaned;

    if (combined.length >= 250) {
      return combined.slice(0, maxChars).trim();
    }
  } catch {
    // Fall through to Jina Reader fallback below
  }

  // Fallback: free Jina Reader proxy for sites that block bots or require JS rendering
  try {
    const readerRes = await fetch(`https://r.jina.ai/${parsed.toString()}`, {
      headers: { Accept: "text/plain" },
      signal: AbortSignal.timeout(8000),
    });
    if (readerRes.ok) {
      const md = (await readerRes.text()).trim();
      if (md.length >= 200) {
        return md.slice(0, maxChars).trim();
      }
    }
  } catch {
    // ignore
  }

  return "";
}

import { sha256 } from "../utils";

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
  "source",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
]);

export function canonicalizeUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith("utm_")) {
        parsed.searchParams.delete(key);
      }
    }
    // Remove trailing slash on non-root paths
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return raw.trim();
  }
}

export function normalizeTextForHash(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function computeContentHash(title: string, url?: string): string {
  const normalizedTitle = normalizeTextForHash(title);
  if (normalizedTitle.length >= 12) {
    return sha256(normalizedTitle);
  }
  return sha256(`${normalizedTitle}|${url ? canonicalizeUrl(url) : ""}`);
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(normalizeTextForHash(a).split(" ").filter((w) => w.length > 2));
  const setB = new Set(normalizeTextForHash(b).split(" ").filter((w) => w.length > 2));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  return intersection / (setA.size + setB.size - intersection);
}

export function isNearDuplicate(titleA: string, titleB: string, threshold = 0.82): boolean {
  if (!titleA || !titleB) return false;
  if (normalizeTextForHash(titleA) === normalizeTextForHash(titleB)) return true;
  return jaccardSimilarity(titleA, titleB) >= threshold;
}

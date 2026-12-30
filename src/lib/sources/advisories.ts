import { getEnv } from "../env";
import { sanitizeExternalUrl } from "../security";
import { truncate } from "../utils";
import { FETCH_HEADERS, type AdapterResult, type NormalizedRiskInput } from "./types";

interface GitHubAdvisory {
  ghsa_id: string;
  cve_id?: string | null;
  summary?: string;
  description?: string;
  severity?: string;
  html_url?: string;
  published_at?: string;
  cvss?: { score?: number | null } | null;
  vulnerabilities?: Array<{
    package?: { ecosystem?: string; name?: string };
    first_patched_version?: string | null;
  }>;
}

function mapSeverity(raw: string | undefined): NormalizedRiskInput["severity"] {
  const s = (raw || "").toUpperCase();
  if (s === "CRITICAL") return "CRITICAL";
  if (s === "HIGH") return "HIGH";
  if (s === "MODERATE" || s === "MEDIUM") return "MEDIUM";
  return "LOW";
}

export async function fetchGitHubAdvisoriesAdapter(baseUrl?: string): Promise<AdapterResult> {
  const env = getEnv();
  const headers: Record<string, string> = {
    ...FETCH_HEADERS,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }

  const endpoint = baseUrl?.includes("advisories")
    ? baseUrl.split("?")[0]
    : "https://api.github.com/advisories";

  const url = `${endpoint}?type=reviewed&per_page=25`;
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  if (res.status === 403 || res.status === 429) {
    throw new Error(`GitHub Advisory API rate limit reached (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    throw new Error(`GitHub Advisory API returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as GitHubAdvisory[];
  const risks: NormalizedRiskInput[] = [];

  for (const adv of data || []) {
    if (!adv.ghsa_id || !adv.summary) continue;

    const affected = (adv.vulnerabilities || [])
      .map((v) =>
        v.package?.name
          ? `${v.package.ecosystem || "pkg"}:${v.package.name}`
          : null
      )
      .filter((x): x is string => Boolean(x))
      .slice(0, 6);

    const patches = (adv.vulnerabilities || [])
      .map((v) => (v.first_patched_version && v.package?.name ? `${v.package.name} >= ${v.first_patched_version}` : null))
      .filter((x): x is string => Boolean(x));

    const label = adv.cve_id ? `${adv.cve_id} — ${adv.summary}` : `${adv.ghsa_id} — ${adv.summary}`;
    const published = adv.published_at ? new Date(adv.published_at) : new Date();

    risks.push({
      externalId: adv.ghsa_id,
      title: truncate(label, 240),
      description: truncate(adv.description || adv.summary, 1200),
      riskCategory: adv.cve_id ? "CVE" : "SECURITY_ADVISORY",
      severity: mapSeverity(adv.severity),
      cvssScore: adv.cvss?.score ?? null,
      affectedProducts: affected,
      advisoryUrl: sanitizeExternalUrl(adv.html_url),
      sourceName: "GitHub Security Advisories",
      mitigation:
        patches.length > 0
          ? `Upgrade affected packages: ${patches.slice(0, 4).join(", ")}. Verify against the official advisory.`
          : "Review the official advisory for vendor patches or workarounds.",
      publishedAt: Number.isNaN(published.getTime()) ? new Date() : published,
    });
  }

  return { fetched: risks.length, risks };
}

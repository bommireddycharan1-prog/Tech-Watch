import { getEnv } from "../env";
import { sanitizeExternalUrl } from "../security";
import { FETCH_HEADERS, type AdapterResult, type NormalizedRepositoryInput } from "./types";

interface GitHubRepoItem {
  id: number;
  full_name: string;
  name: string;
  owner?: { login?: string };
  description?: string | null;
  language?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
  license?: { spdx_id?: string; name?: string } | null;
  topics?: string[];
  html_url?: string;
  created_at?: string;
  pushed_at?: string;
  updated_at?: string;
}

export async function fetchGitHubAdapter(baseUrl?: string): Promise<AdapterResult> {
  const env = getEnv();
  const headers: Record<string, string> = {
    ...FETCH_HEADERS,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const endpoint = baseUrl?.includes("search/repositories")
    ? baseUrl.split("?")[0]
    : "https://api.github.com/search/repositories";

  // Single combined query to respect unauthenticated GitHub Search API rate limits
  const q = `(topic:ai OR topic:llm OR topic:agent) pushed:>${thirtyDaysAgo} stars:>500`;
  const url = `${endpoint}?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`;
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  if (res.status === 403 || res.status === 429) {
    throw new Error(
      `GitHub API rate limit reached (HTTP ${res.status}). Configure GITHUB_TOKEN in .env to raise limit to 5,000 req/hr.`
    );
  }
  if (!res.ok) {
    throw new Error(`GitHub API error (HTTP ${res.status})`);
  }

  const data = (await res.json()) as { items?: GitHubRepoItem[] };
  const repositories: NormalizedRepositoryInput[] = [];
  for (const repo of data.items || []) {
    const safeUrl = sanitizeExternalUrl(repo.html_url);
    if (!safeUrl) continue;

    repositories.push({
      externalId: String(repo.id),
      fullName: repo.full_name,
      name: repo.name,
      owner: repo.owner?.login || repo.full_name.split("/")[0] || "unknown",
      description: repo.description || null,
      language: repo.language || null,
      stars: repo.stargazers_count ?? 0,
      forks: repo.forks_count ?? 0,
      openIssues: repo.open_issues_count ?? 0,
      license:
        repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION"
          ? repo.license.spdx_id
          : repo.license?.name || null,
      topics: (repo.topics || []).slice(0, 8),
      url: safeUrl,
      repoCreatedAt: repo.created_at ? new Date(repo.created_at) : null,
      repoUpdatedAt: new Date(repo.pushed_at || repo.updated_at || Date.now()),
    });
  }

  return { fetched: repositories.length, repositories };
}

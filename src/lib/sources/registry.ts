import { fetchRssAdapter } from "./rss";
import { fetchGitHubAdapter } from "./github";
import { fetchArxivAdapter } from "./arxiv";
import { fetchHackerNewsAdapter } from "./hackernews";
import { fetchOpenRouterModelsAdapter } from "./openrouter";
import { fetchGitHubAdvisoriesAdapter } from "./advisories";
import type { AdapterResult } from "./types";

export interface SourceDescriptor {
  type: string;
  url: string;
  name: string;
}

export async function runSourceAdapter(source: SourceDescriptor): Promise<AdapterResult> {
  switch (source.type.toUpperCase()) {
    case "RSS":
    case "ATOM":
      return fetchRssAdapter(source.url, source.name);
    case "GITHUB":
      return fetchGitHubAdapter(source.url);
    case "ARXIV":
      return fetchArxivAdapter(source.url);
    case "HACKERNEWS":
      return fetchHackerNewsAdapter(source.url);
    case "OPENROUTER":
      return fetchOpenRouterModelsAdapter(source.url);
    case "ADVISORIES":
      return fetchGitHubAdvisoriesAdapter(source.url);
    default:
      throw new Error(`Unsupported source adapter type: ${source.type}`);
  }
}

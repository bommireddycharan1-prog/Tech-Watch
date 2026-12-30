export interface NormalizedArticleInput {
  canonicalUrl: string;
  title: string;
  summary: string;
  content?: string | null;
  author?: string | null;
  imageUrl?: string | null;
  sourceName: string;
  publishedAt: Date;
  tags?: string[];
}

export interface NormalizedAIModelInput {
  externalId: string;
  name: string;
  provider: string;
  category:
    | "LLM"
    | "REASONING"
    | "CODING"
    | "IMAGE_GEN"
    | "IMAGE_EDIT"
    | "VIDEO_GEN"
    | "AUDIO"
    | "MULTIMODAL"
    | "EMBEDDING"
    | "OPEN_SOURCE";
  version?: string | null;
  description?: string | null;
  contextWindow?: number | null;
  inputPricePerM?: number | null;
  outputPricePerM?: number | null;
  hasFreeTier: boolean;
  apiAvailable: boolean;
  isOpenSource: boolean;
  license?: string | null;
  modalities: string[];
  capabilities: string[];
  pricingVerified: boolean;
  docsUrl?: string | null;
  announcementUrl?: string | null;
  sourceName: string;
  releasedAt?: Date | null;
}

export interface NormalizedRepositoryInput {
  externalId: string;
  fullName: string;
  name: string;
  owner: string;
  description?: string | null;
  language?: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  license?: string | null;
  latestRelease?: string | null;
  releaseUrl?: string | null;
  topics: string[];
  url: string;
  repoCreatedAt?: Date | null;
  repoUpdatedAt: Date;
}

export interface NormalizedPaperInput {
  externalId: string;
  title: string;
  summary: string;
  authors: string[];
  categories: string[];
  primaryCat?: string | null;
  url: string;
  pdfUrl?: string | null;
  sourceName: string;
  publishedAt: Date;
}

export interface NormalizedRiskInput {
  externalId: string;
  title: string;
  description: string;
  riskCategory:
    | "CVE"
    | "SECURITY_ADVISORY"
    | "DEPRECATED_MODEL"
    | "API_SUNSET"
    | "PRICE_INCREASE"
    | "LICENSE_CHANGE"
    | "SERVICE_DISRUPTION";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  cvssScore?: number | null;
  affectedProducts: string[];
  advisoryUrl?: string | null;
  sourceName: string;
  mitigation?: string | null;
  publishedAt: Date;
}

export interface AdapterResult {
  fetched: number;
  articles?: NormalizedArticleInput[];
  models?: NormalizedAIModelInput[];
  repositories?: NormalizedRepositoryInput[];
  papers?: NormalizedPaperInput[];
  risks?: NormalizedRiskInput[];
}

export const FETCH_HEADERS = {
  "User-Agent": "TechWatch-Intelligence/1.0 (+https://github.com/tech-watch)",
  Accept: "application/json, application/xml, text/xml, application/rss+xml, application/atom+xml, */*",
};

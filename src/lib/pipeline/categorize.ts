const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "cybersecurity": [
    "vulnerability", "cve-", "zero-day", "ransomware", "malware", "exploit", "breach",
    "phishing", "security advisory", "cisa", "patch", "encryption", "cyberattack",
  ],
  "artificial-intelligence": [
    "openai", "anthropic", "claude", "gemini", "gpt-", "llm", "language model",
    "reasoning model", "ai agent", "diffusion", "deepmind", "transformer", "neural",
    "machine learning", "hugging face", "mistral", "deepseek", "multimodal", "embedding",
  ],
  "software-development": [
    "typescript", "javascript", "python", "rust", "golang", "github", "open source",
    "open-source", "compiler", "framework", "sdk", "api release", "developer", "ide",
    "library", "package", "react", "next.js", "node.js",
  ],
  "cloud-computing": [
    "kubernetes", "docker", "serverless", "aws", "azure", "gcp", "cloudflare",
    "edge compute", "data center", "infrastructure", "container", "terraform", "cloud",
  ],
  "robotics": [
    "robot", "humanoid", "actuator", "autonomous vehicle", "drone", "lidar", "embodied ai",
  ],
  "space-technology": [
    "spacex", "rocket", "satellite", "orbit", "nasa", "lunar", "mars", "launch vehicle", "starlink",
  ],
  "hardware": [
    "gpu", "nvidia", "amd", "intel", "tsmc", "semiconductor", "chip", "processor",
    "silicon", "tpu", "npu", "blackwell", "accelerator", "wafer",
  ],
  "smartphones": [
    "iphone", "android", "pixel", "galaxy", "ios ", "smartphone", "snapdragon", "mobile chip",
  ],
  "gaming-technology": [
    "unreal engine", "ray tracing", "playstation", "xbox", "nintendo", "steam", "game engine", "gpu driver",
  ],
  "startups": [
    "raises", "series a", "series b", "seed round", "funding", "valuation", "yc ", "startup", "acquires", "acquisition",
  ],
  "science-and-research": [
    "arxiv", "paper", "researchers", "peer-reviewed", "quantum", "breakthrough", "study", "benchmark", "biology", "physics",
  ],
  "enterprise-technology": [
    "enterprise", "saas", "governance", "compliance", "erp", "crm", "soc 2", "gdpr", "regulation",
  ],
  "emerging-technologies": [
    "quantum computing", "fusion", "biotech", "neuromorphic", "photonics", "solid-state battery", "brain-computer",
  ],
};

export function inferCategorySlug(text: string, fallbackSlug = "emerging-technologies"): string {
  const lower = text.toLowerCase();
  let bestSlug = fallbackSlug;
  let bestScore = 0;

  for (const [slug, words] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const word of words) {
      if (lower.includes(word)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSlug = slug;
    }
  }

  return bestSlug;
}

export function computeImportance(text: string, isOfficialSource: boolean): {
  level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  score: number;
} {
  const lower = text.toLowerCase();
  let score = isOfficialSource ? 58 : 42;

  const criticalTerms = ["zero-day", "critical vulnerability", "cve-", "actively exploited", "emergency patch", "major outage", "discontinued"];
  const highTerms = ["launch", "announces", "introducing", "releases", "open-source", "open weight", "pricing", "deprecated", "acquisition", "breakthrough", "benchmark", "api", "reasoning", "security advisory"];
  const lowTerms = ["podcast", "newsletter", "opinion", "recap", "weekly roundup"];

  for (const t of criticalTerms) if (lower.includes(t)) score += 22;
  for (const t of highTerms) if (lower.includes(t)) score += 7;
  for (const t of lowTerms) if (lower.includes(t)) score -= 12;

  score = Math.max(10, Math.min(100, score));

  let level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "MEDIUM";
  if (score >= 85) level = "CRITICAL";
  else if (score >= 68) level = "HIGH";
  else if (score < 40) level = "LOW";

  return { level, score };
}

export const KNOWN_COMPANIES: Array<{ slug: string; name: string; aliases: string[] }> = [
  { slug: "openai", name: "OpenAI", aliases: ["openai", "chatgpt", "sora", "codex", "sam altman"] },
  { slug: "google", name: "Google", aliases: ["google", "deepmind", "gemini", "alphabet", "vertex ai"] },
  { slug: "anthropic", name: "Anthropic", aliases: ["anthropic", "claude"] },
  { slug: "nvidia", name: "NVIDIA", aliases: ["nvidia", "cuda", "blackwell", "hopper", "geforce"] },
  { slug: "groq", name: "Groq", aliases: ["groq", "lpu"] },
  { slug: "microsoft", name: "Microsoft", aliases: ["microsoft", "azure", "github copilot"] },
  { slug: "meta", name: "Meta", aliases: ["meta ai", "llama ", "pytorch", "facebook"] },
  { slug: "apple", name: "Apple", aliases: ["apple", "iphone", "apple intelligence", "apple silicon"] },
  { slug: "amazon", name: "Amazon", aliases: ["amazon", "aws", "bedrock", "trainium", "graviton"] },
  { slug: "deepseek", name: "DeepSeek", aliases: ["deepseek"] },
  { slug: "cloudflare", name: "Cloudflare", aliases: ["cloudflare", "workers ai"] },
  { slug: "hugging-face", name: "Hugging Face", aliases: ["hugging face", "huggingface"] },
  { slug: "mistral", name: "Mistral AI", aliases: ["mistral"] },
];

export const KNOWN_TECHNOLOGIES: Array<{ slug: string; name: string; category: string; keywords: string[] }> = [
  { slug: "ai-agents", name: "AI Agents", category: "Artificial Intelligence", keywords: ["ai agent", "coding agent", "autonomous agent", "agentic", "mcp", "tool use"] },
  { slug: "reasoning-models", name: "Reasoning Models", category: "Artificial Intelligence", keywords: ["reasoning model", "chain of thought", "test-time compute", "o1", "o3", "r1", "thinking model"] },
  { slug: "multimodal-ai", name: "Multimodal AI", category: "Artificial Intelligence", keywords: ["multimodal", "vision-language", "vlm", "audio model", "video generation"] },
  { slug: "rag", name: "Retrieval-Augmented Generation", category: "Artificial Intelligence", keywords: ["rag", "retrieval-augmented", "vector database", "embedding"] },
  { slug: "local-inference", name: "Local & Edge Inference", category: "Hardware & AI", keywords: ["local llm", "quantization", "ollama", "vllm", "on-device", "edge ai", "webgpu"] },
  { slug: "open-weight-models", name: "Open-Weight Models", category: "Open Source AI", keywords: ["open-weight", "open weight", "open-source model", "apache 2.0", "llama", "qwen"] },
  { slug: "kubernetes", name: "Kubernetes & Cloud Native", category: "Cloud Computing", keywords: ["kubernetes", "k8s", "cncf", "container", "ebpf"] },
  { slug: "zero-trust-security", name: "Supply Chain & Zero-Trust Security", category: "Cybersecurity", keywords: ["supply chain", "zero-trust", "cve-", "sandbox", "post-quantum"] },
  { slug: "rust-ecosystem", name: "Rust Systems Ecosystem", category: "Software Development", keywords: ["rust", "cargo", "wasm", "webassembly"] },
  { slug: "mcp", name: "Model Context Protocol (MCP)", category: "Developer Tools", keywords: ["model context protocol", "mcp server", "mcp client"] },
  { slug: "quantum-computing", name: "Quantum Computing", category: "Emerging Technologies", keywords: ["quantum computing", "qubit", "quantum error", "post-quantum"] },
  { slug: "robotics-embodied", name: "Embodied AI & Robotics", category: "Robotics", keywords: ["humanoid", "embodied ai", "robotics", "autonomous robot"] },
];

export function matchCompanySlug(text: string): string | null {
  const lower = text.toLowerCase();
  for (const company of KNOWN_COMPANIES) {
    if (company.aliases.some((alias) => lower.includes(alias))) {
      return company.slug;
    }
  }
  return null;
}

export function extractEntities(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();

  for (const company of KNOWN_COMPANIES) {
    if (company.aliases.some((a) => lower.includes(a))) {
      found.add(company.name);
    }
  }
  for (const tech of KNOWN_TECHNOLOGIES) {
    if (tech.keywords.some((k) => lower.includes(k))) {
      found.add(tech.name);
    }
  }

  return Array.from(found);
}

export function matchTechnologies(text: string) {
  const lower = text.toLowerCase();
  return KNOWN_TECHNOLOGIES.filter((tech) => tech.keywords.some((k) => lower.includes(k)));
}

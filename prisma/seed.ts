import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const CATEGORIES = [
  { slug: "artificial-intelligence", name: "Artificial Intelligence", description: "Foundation models, agents, reasoning, and applied AI systems.", icon: "Brain", color: "#3b82f6", sortOrder: 1 },
  { slug: "cybersecurity", name: "Cybersecurity", description: "Vulnerabilities, CVEs, advisories, zero-days, and defense.", icon: "ShieldAlert", color: "#ef4444", sortOrder: 2 },
  { slug: "software-development", name: "Software Development", description: "Languages, frameworks, SDKs, dev tools, and open-source ecosystems.", icon: "Code2", color: "#10b981", sortOrder: 3 },
  { slug: "cloud-computing", name: "Cloud Computing", description: "Infrastructure, Kubernetes, serverless, edge, and distributed systems.", icon: "Cloud", color: "#06b6d4", sortOrder: 4 },
  { slug: "robotics", name: "Robotics", description: "Autonomous systems, embodied AI, actuators, and industrial robotics.", icon: "Bot", color: "#f59e0b", sortOrder: 5 },
  { slug: "space-technology", name: "Space Technology", description: "Launches, satellites, orbital compute, and propulsion.", icon: "Rocket", color: "#8b5cf6", sortOrder: 6 },
  { slug: "hardware", name: "Hardware", description: "Semiconductors, GPUs, accelerators, silicon, and compute architecture.", icon: "Cpu", color: "#ec4899", sortOrder: 7 },
  { slug: "smartphones", name: "Smartphones", description: "Mobile platforms, on-device AI, SoCs, and consumer devices.", icon: "Smartphone", color: "#14b8a6", sortOrder: 8 },
  { slug: "gaming-technology", name: "Gaming Technology", description: "Game engines, real-time graphics, ray tracing, and simulation.", icon: "Gamepad2", color: "#a855f7", sortOrder: 9 },
  { slug: "startups", name: "Startups", description: "New ventures, funding rounds, developer launches, and market shifts.", icon: "Sparkles", color: "#f97316", sortOrder: 10 },
  { slug: "science-and-research", name: "Science and Research", description: "Peer-reviewed papers, preprints, breakthroughs, and benchmarks.", icon: "FlaskConical", color: "#6366f1", sortOrder: 11 },
  { slug: "enterprise-technology", name: "Enterprise Technology", description: "Enterprise platforms, governance, compliance, and digital operations.", icon: "Building2", color: "#64748b", sortOrder: 12 },
  { slug: "emerging-technologies", name: "Emerging Technologies", description: "Quantum computing, biotechnology, energy tech, and early signals.", icon: "Radar", color: "#eab308", sortOrder: 13 },
];

const COMPANIES = [
  { slug: "openai", name: "OpenAI", description: "AI research and deployment company behind GPT, o-series reasoning models, and ChatGPT.", website: "https://openai.com", blogUrl: "https://openai.com/news/", githubOrg: "openai", headquarters: "San Francisco, USA", foundedYear: 2015, category: "AI Research", logoColor: "#10b981" },
  { slug: "google", name: "Google", description: "Global technology leader building Gemini, DeepMind research, Android, Cloud, and TPU silicon.", website: "https://ai.google", blogUrl: "https://blog.google/technology/ai/", githubOrg: "google", headquarters: "Mountain View, USA", foundedYear: 1998, category: "AI & Cloud", logoColor: "#3b82f6" },
  { slug: "anthropic", name: "Anthropic", description: "AI safety and research company developing the Claude model family and developer tools.", website: "https://www.anthropic.com", blogUrl: "https://www.anthropic.com/news", githubOrg: "anthropics", headquarters: "San Francisco, USA", foundedYear: 2021, category: "AI Safety & Models", logoColor: "#f59e0b" },
  { slug: "nvidia", name: "NVIDIA", description: "Accelerated computing leader designing GPUs, CUDA software, and AI data-center platforms.", website: "https://www.nvidia.com", blogUrl: "https://blogs.nvidia.com/", githubOrg: "NVIDIA", headquarters: "Santa Clara, USA", foundedYear: 1993, category: "Hardware & AI", logoColor: "#84cc16" },
  { slug: "microsoft", name: "Microsoft", description: "Cloud, developer, and enterprise software company operating Azure, GitHub, and Copilot.", website: "https://www.microsoft.com", blogUrl: "https://blogs.microsoft.com/ai/", githubOrg: "microsoft", headquarters: "Redmond, USA", foundedYear: 1975, category: "Cloud & Enterprise", logoColor: "#0ea5e9" },
  { slug: "meta", name: "Meta", description: "Technology company advancing open-weight Llama models, PyTorch, and spatial computing.", website: "https://ai.meta.com", blogUrl: "https://ai.meta.com/blog/", githubOrg: "meta-llama", headquarters: "Menlo Park, USA", foundedYear: 2004, category: "AI & Open Source", logoColor: "#6366f1" },
  { slug: "apple", name: "Apple", description: "Consumer hardware and platform company developing Apple Silicon, iOS, macOS, and Apple Intelligence.", website: "https://www.apple.com", blogUrl: "https://machinelearning.apple.com/", githubOrg: "apple", headquarters: "Cupertino, USA", foundedYear: 1976, category: "Hardware & Consumer", logoColor: "#94a3b8" },
  { slug: "amazon", name: "Amazon", description: "Cloud and technology company operating AWS, Bedrock, Graviton, and Trainium infrastructure.", website: "https://aws.amazon.com", blogUrl: "https://aws.amazon.com/blogs/machine-learning/", githubOrg: "aws", headquarters: "Seattle, USA", foundedYear: 1994, category: "Cloud Infrastructure", logoColor: "#f97316" },
  { slug: "deepseek", name: "DeepSeek", description: "AI research organization releasing efficient open-weight reasoning and coding language models.", website: "https://www.deepseek.com", blogUrl: "https://api-docs.deepseek.com/", githubOrg: "deepseek-ai", headquarters: "Hangzhou, China", foundedYear: 2023, category: "Open-Weight AI", logoColor: "#8b5cf6" },
  { slug: "cloudflare", name: "Cloudflare", description: "Connectivity cloud providing edge compute, Workers AI, DNS, and internet security infrastructure.", website: "https://www.cloudflare.com", blogUrl: "https://blog.cloudflare.com/", githubOrg: "cloudflare", headquarters: "San Francisco, USA", foundedYear: 2009, category: "Edge & Security", logoColor: "#fb923c" },
  { slug: "hugging-face", name: "Hugging Face", description: "Open-source AI collaboration platform hosting models, datasets, Transformers, and Spaces.", website: "https://huggingface.co", blogUrl: "https://huggingface.co/blog", githubOrg: "huggingface", headquarters: "New York, USA", foundedYear: 2016, category: "Open-Source AI", logoColor: "#eab308" },
  { slug: "mistral", name: "Mistral AI", description: "European AI laboratory building open-weight and commercial frontier models.", website: "https://mistral.ai", blogUrl: "https://mistral.ai/news/", githubOrg: "mistralai", headquarters: "Paris, France", foundedYear: 2023, category: "AI Models", logoColor: "#ef4444" },
  { slug: "groq", name: "Groq", description: "AI inference company building LPU accelerators for ultra-fast LLM serving.", website: "https://groq.com", blogUrl: "https://groq.com/blog/", githubOrg: "groq", headquarters: "Mountain View, USA", foundedYear: 2016, category: "AI Inference & Silicon", logoColor: "#f43f5e" },
];

const SOURCES = [
  { slug: "openrouter-models", name: "OpenRouter Public Model Catalog", type: "OPENROUTER", url: "https://openrouter.ai/api/v1/models", categorySlug: "artificial-intelligence", frequencyMinutes: 180, rateLimitNote: "Public catalog endpoint, no API key required.", isOfficial: true },
  { slug: "github-trending-ai", name: "GitHub Trending AI & Dev Repositories", type: "GITHUB", url: "https://api.github.com/search/repositories", categorySlug: "software-development", frequencyMinutes: 120, rateLimitNote: "60 req/hr unauthenticated; 5,000 req/hr with GITHUB_TOKEN.", authEnvVar: "GITHUB_TOKEN", isOfficial: true },
  { slug: "github-security-advisories", name: "GitHub Security Advisories (CVEs)", type: "ADVISORIES", url: "https://api.github.com/advisories", categorySlug: "cybersecurity", frequencyMinutes: 120, rateLimitNote: "Official GitHub Advisory Database public REST endpoint.", authEnvVar: "GITHUB_TOKEN", isOfficial: true },
  { slug: "arxiv-ai-cs", name: "arXiv Computer Science & AI Papers", type: "ARXIV", url: "https://export.arxiv.org/api/query", categorySlug: "science-and-research", frequencyMinutes: 240, rateLimitNote: "Max 1 request every 3 seconds per arXiv API guidelines.", isOfficial: true },
  { slug: "hackernews-top", name: "Hacker News Top Stories API", type: "HACKERNEWS", url: "https://hacker-news.firebaseio.com/v0", categorySlug: "startups", frequencyMinutes: 60, rateLimitNote: "Official public Firebase read API.", isOfficial: true },
  { slug: "openai-news-rss", name: "OpenAI Official News", type: "RSS", url: "https://openai.com/news/rss.xml", categorySlug: "artificial-intelligence", frequencyMinutes: 60, isOfficial: true },
  { slug: "google-ai-blog", name: "Google AI Blog", type: "RSS", url: "https://blog.google/technology/ai/rss/", categorySlug: "artificial-intelligence", frequencyMinutes: 60, isOfficial: true },
  { slug: "huggingface-blog", name: "Hugging Face Blog", type: "RSS", url: "https://huggingface.co/blog/feed.xml", categorySlug: "artificial-intelligence", frequencyMinutes: 120, isOfficial: true },
  { slug: "cloudflare-blog", name: "Cloudflare Official Blog", type: "RSS", url: "https://blog.cloudflare.com/rss/", categorySlug: "cloud-computing", frequencyMinutes: 120, isOfficial: true },
  { slug: "github-blog", name: "GitHub Official Blog", type: "RSS", url: "https://github.blog/feed/", categorySlug: "software-development", frequencyMinutes: 120, isOfficial: true },
  { slug: "kubernetes-blog", name: "Kubernetes Official Blog", type: "RSS", url: "https://kubernetes.io/feed.xml", categorySlug: "cloud-computing", frequencyMinutes: 180, isOfficial: true },
  { slug: "cisa-advisories", name: "CISA Cybersecurity Advisories", type: "RSS", url: "https://www.cisa.gov/cybersecurity-advisories/all.xml", categorySlug: "cybersecurity", frequencyMinutes: 60, isOfficial: true },
  { slug: "krebs-security", name: "Krebs on Security", type: "RSS", url: "https://krebsonsecurity.com/feed/", categorySlug: "cybersecurity", frequencyMinutes: 120, isOfficial: true },
  { slug: "techcrunch-feed", name: "TechCrunch Technology Feed", type: "RSS", url: "https://techcrunch.com/feed/", categorySlug: "startups", frequencyMinutes: 60, isOfficial: true },
  { slug: "arstechnica-tech", name: "Ars Technica Technology Lab", type: "RSS", url: "https://feeds.arstechnica.com/arstechnica/technology-lab", categorySlug: "hardware", frequencyMinutes: 90, isOfficial: true },
  { slug: "theverge-rss", name: "The Verge Tech News", type: "RSS", url: "https://www.theverge.com/rss/index.xml", categorySlug: "emerging-technologies", frequencyMinutes: 90, isOfficial: true },
  { slug: "mit-tech-review", name: "MIT Technology Review", type: "RSS", url: "https://www.technologyreview.com/feed/", categorySlug: "science-and-research", frequencyMinutes: 180, isOfficial: true },
  // Deep-coverage public news RSS feeds for core AI focus (zero-to-100% news, safety, rumors, deprecations)
  { slug: "deep-openai-news", name: "OpenAI Deep Coverage", type: "RSS", url: "https://news.google.com/rss/search?q=OpenAI+OR+%22Sam+Altman%22+OR+ChatGPT&hl=en-US&gl=US&ceid=US:en", categorySlug: "artificial-intelligence", frequencyMinutes: 60, isOfficial: false },
  { slug: "deep-claude-news", name: "Anthropic & Claude Deep Coverage", type: "RSS", url: "https://news.google.com/rss/search?q=Anthropic+OR+%22Claude+AI%22+OR+%22Claude+safety%22&hl=en-US&gl=US&ceid=US:en", categorySlug: "artificial-intelligence", frequencyMinutes: 60, isOfficial: false },
  { slug: "deep-nvidia-news", name: "NVIDIA AI Deep Coverage", type: "RSS", url: "https://news.google.com/rss/search?q=NVIDIA+AI+OR+Blackwell+OR+CUDA+GPU&hl=en-US&gl=US&ceid=US:en", categorySlug: "hardware", frequencyMinutes: 60, isOfficial: false },
  { slug: "deep-gemini-news", name: "Google Gemini Deep Coverage", type: "RSS", url: "https://news.google.com/rss/search?q=%22Google+Gemini%22+OR+%22Gemini+2%22+OR+DeepMind&hl=en-US&gl=US&ceid=US:en", categorySlug: "artificial-intelligence", frequencyMinutes: 60, isOfficial: false },
  { slug: "deep-groq-news", name: "Groq AI Deep Coverage", type: "RSS", url: "https://news.google.com/rss/search?q=Groq+AI+OR+Groq+LPU+inference&hl=en-US&gl=US&ceid=US:en", categorySlug: "artificial-intelligence", frequencyMinutes: 90, isOfficial: false },
  { slug: "deep-ai-safety", name: "AI Safety, AGI & Industry Signals", type: "RSS", url: "https://news.google.com/rss/search?q=%22AI+safety%22+OR+%22AI+doomsday%22+OR+%22AGI%22+OR+%22OpenAI+safety%22&hl=en-US&gl=US&ceid=US:en", categorySlug: "artificial-intelligence", frequencyMinutes: 90, isOfficial: false },
];

async function main() {
  console.log("Seeding TECH WATCH reference data (categories, official sources, tracked companies)...");

  // 1. Categories
  const categoryMap = new Map<string, string>();
  for (const cat of CATEGORIES) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, icon: cat.icon, color: cat.color, sortOrder: cat.sortOrder },
      create: cat,
    });
    categoryMap.set(cat.slug, saved.id);
  }
  console.log(`  Upserted ${CATEGORIES.length} categories.`);

  // 2. Tracked Companies (real organizations, no fake stats)
  for (const company of COMPANIES) {
    await prisma.company.upsert({
      where: { slug: company.slug },
      update: {
        name: company.name,
        description: company.description,
        website: company.website,
        blogUrl: company.blogUrl,
        githubOrg: company.githubOrg,
        headquarters: company.headquarters,
        foundedYear: company.foundedYear,
        category: company.category,
        logoColor: company.logoColor,
      },
      create: { ...company, isTracked: true, isDemo: false },
    });
  }
  console.log(`  Upserted ${COMPANIES.length} tracked companies.`);

  // 3. Official Data Sources (legitimate public APIs & RSS feeds)
  for (const src of SOURCES) {
    const categoryId = categoryMap.get(src.categorySlug) ?? null;
    await prisma.source.upsert({
      where: { slug: src.slug },
      update: {
        name: src.name,
        type: src.type,
        url: src.url,
        categoryId,
        frequencyMinutes: src.frequencyMinutes,
        rateLimitNote: src.rateLimitNote ?? null,
        authEnvVar: src.authEnvVar ?? null,
        isOfficial: src.isOfficial,
      },
      create: {
        slug: src.slug,
        name: src.name,
        type: src.type,
        url: src.url,
        categoryId,
        enabled: true,
        frequencyMinutes: src.frequencyMinutes,
        rateLimitNote: src.rateLimitNote ?? null,
        authEnvVar: src.authEnvVar ?? null,
        isOfficial: src.isOfficial,
      },
    });
  }
  console.log(`  Upserted ${SOURCES.length} official data sources.`);

  // 4. Optional initial Admin user ONLY when ADMIN_EMAIL and ADMIN_PASSWORD are provided
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (adminEmail && adminPassword && !adminPassword.startsWith("replace-with-")) {
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existing) {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      await prisma.user.create({
        data: {
          email: adminEmail,
          name: "Tech Watch Admin",
          passwordHash,
          role: "ADMIN",
          emailVerified: new Date(),
          preferences: { create: { theme: "dark" } },
        },
      });
      console.log(`  Created initial ADMIN user: ${adminEmail}`);
    } else {
      console.log(`  Admin user already exists: ${adminEmail}`);
    }
  } else {
    console.log("  Skipped admin user creation (set ADMIN_EMAIL and ADMIN_PASSWORD in .env to bootstrap one).");
  }

  console.log("Seed complete. No fabricated articles, models, or statistics were inserted.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

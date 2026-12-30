# TECH WATCH

**Monitor the Present. Understand the Changes. Discover the Future.**

TECH WATCH is a production-ready Global Technology Intelligence and Research Platform built with Next.js App Router, TypeScript, Tailwind CSS, Prisma ORM, and real public technology data sources.

Unlike conventional news aggregators, TECH WATCH connects AI models, official announcements, GitHub open-source momentum, arXiv research papers, security advisories (CVEs), historical pricing/quota changes, emerging-technology signals, and autonomous monitoring agents inside one unified platform — with **zero fabricated production intelligence**.

## Key Features

- **Main Command Dashboard**: Global live KPIs, daily source-grounded intelligence briefing, category distribution chart, trending AI models, emerging signals, and latest verified developments.
- **AI Intelligence Centre**: Live AI model catalog sourced from OpenRouter's public API with context windows, input/output pricing, free-tier flags, modalities, and multi-model side-by-side comparison.
- **Global Technology News Centre**: 13 technology categories, deduplication (canonical URL + hash + Jaccard similarity), filters, bookmarks, reading history, and on-demand intelligence analysis.
- **Product & Launch Tracker**: Automated launch detection from official company feeds with category/pricing filtering and bookmarking.
- **Developer Intelligence Hub**: GitHub repository monitoring, velocity (stars/day), language facets, licenses, and developer security advisories.
- **Company Intelligence Tracker**: Profiles for 12+ tracked global leaders (OpenAI, Google, Anthropic, NVIDIA, Microsoft, Meta, Apple, Amazon, DeepSeek, Cloudflare, Hugging Face, Mistral) with timelines and follow/unfollow watchlists.
- **AI Research & Analysis Engine**: Grounded Q&A with citations, dates, uncertainty notes, and saved session history. Works transparently in deterministic retrieval mode without an API key and upgrades automatically when OpenAI, Anthropic, or Gemini is configured.
- **Future Radar**: Explainable emerging-technology scoring (frequency, source diversity, recency, growth) plus latest arXiv CS/AI papers.
- **Technology Relationship Map**: Interactive SVG knowledge graph linking companies, AI models, and technologies with supporting evidence links.
- **Technology Evolution Tracker**: Historical diff log capturing pricing, free-tier quota, context window, deprecation, and license changes.
- **Technology Risk Radar**: Official reviewed CVEs & security advisories from the GitHub Advisory Database with mitigation guidance and honest coverage disclaimer.
- **Opportunity Detector**: Evidence-backed opportunity hypotheses clearly labeled as unvalidated.
- **Autonomous Research Agents**: Natural-language monitoring tasks with schedules, pause/resume, manual execution, logs, and deduplicated alerts.
- **Personalisation, Watchlists, Notifications & Global Search**: Per-user isolated watchlists, bookmarks, reading history, in-app alerts, light/dark themes, and unified search (`⌘K`).
- **RBAC-Protected Admin Console**: Manage sources, toggle feeds, trigger live ingestion, inspect ingestion runs, monitor duplicate detection, view AI/integration status, and inspect audit logs.

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set a strong SESSION_SECRET

# 3. Initialize SQLite database & seed official reference data
npx prisma generate
npx prisma db push
npm run db:seed

# 4. Collect real live intelligence from official public sources
npm run ingest

# 5. Start the development server
npm run dev
```

Open `http://localhost:3000`.

### Optional: Create an Admin User

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` and run `npm run db:seed` to bootstrap an administrator account.

### Optional: Enable AI Analysis

Set `AI_PROVIDER` (`openai` | `anthropic` | `gemini`) and the corresponding API key in `.env`. Without credentials, TECH WATCH honestly operates in deterministic extractive mode and never fabricates LLM analysis.

### Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Generate Prisma client and build production bundle |
| `npm run start` | Start production Next.js server |
| `npm run ingest` | Run one live ingestion pass across all enabled sources |
| `npm run worker` | Start continuous background worker |
| `npm run typecheck` | Run TypeScript strict check |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit & integration test suite |
| `npm run db:seed` | Seed categories, tracked companies, and official sources |

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System, database, pipeline, and AI architecture.
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — REST API reference.
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Production PostgreSQL, Docker, and worker deployment.
- [TESTING.md](./TESTING.md) — Test suite, coverage, and verification results.

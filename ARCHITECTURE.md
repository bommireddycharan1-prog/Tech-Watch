# TECH WATCH — Architecture

## System Overview

```mermaid
flowchart LR
  Sources["Official Public Sources\n(RSS, GitHub, arXiv, HN, OpenRouter, Advisories)"] --> Adapters["Modular Source Adapters\nsrc/lib/sources/"]
  Adapters --> Pipeline["Ingestion & Intelligence Pipeline\nsrc/lib/pipeline/"]
  Pipeline --> DB["Relational Database\n(SQLite dev / PostgreSQL prod)"]
  Pipeline --> AI["Provider-Independent AI Layer\nsrc/lib/ai/"]
  DB --> API["Next.js App Router APIs\nsrc/app/api/"]
  API --> UI["Responsive Intelligence UI\nsrc/app/(app)/"]
  Worker["Background Worker\nsrc/worker/"] --> Pipeline
```

## Directory Layout

- `prisma/schema.prisma` — Local SQLite schema.
- `prisma/schema.postgresql.prisma` — Production PostgreSQL mirror schema.
- `prisma/seed.ts` — Seeds 13 categories, 12 tracked companies, 17 official data sources (zero fabricated news/stats).
- `src/lib/sources/` — Pluggable adapters (`rss`, `github`, `arxiv`, `hackernews`, `openrouter`, `advisories`, `registry`).
- `src/lib/pipeline/` — Normalization, deduplication, categorization, entity extraction, change detection, explainable trend scoring, knowledge graph rebuild, daily briefing, ingestion orchestrator, and research-agent runner.
- `src/lib/ai/` — Provider-independent AI layer (`openai` / OpenAI-compatible, `anthropic`, `gemini`, and transparent `deterministic` fallback).
- `src/lib/auth.ts` — bcryptjs password hashing, JWT-wrapped SHA-256 DB session cookies, and server-side `requireAuth()` / `requireAdmin()`.
- `src/lib/security.ts` — SSRF-safe URL validation, HTML stripping, CSRF origin checks, error redaction.
- `src/lib/rate-limit.ts` — Sliding-window rate limiter.
- `src/worker/` — Standalone scheduled worker (`index.ts`) and single-pass runner (`run-once.ts`).
- `src/app/(app)/` — All 17 intelligence modules inside a unified responsive `AppShell`.

## Honest AI Transparency

When no AI credentials are set:
- Article analysis returns `method: "DETERMINISTIC"`, `provider: "local-extractive"`.
- Research Engine returns `method: "DETERMINISTIC_RAG"` with grounded citations from the live database.
- Opportunity Detector labels items `Hypothesis (Unvalidated)`.
- The UI explicitly surfaces when external AI credentials are inactive.

## Database Entities (28 Models)

Auth & Preferences: `User`, `Session`, `PasswordResetToken`, `UserPreference`.
Taxonomy & Ingestion: `Category`, `Source`, `SourceRun`.
Intelligence Records: `Article`, `Company`, `AIModel`, `Product`, `Repository`, `ResearchPaper`, `Technology`.
Analysis & Signals: `EntityRelationship`, `HistoricalChange`, `TrendObservation`, `RiskAlert`, `Opportunity`, `AIAnalysis`, `DailyBriefing`.
Agents & Personalization: `ResearchSession`, `ResearchMessage`, `ResearchTask`, `ResearchExecution`, `WatchlistItem`, `Bookmark`, `ReadingHistory`, `Notification`, `SearchHistory`, `AuditLog`.

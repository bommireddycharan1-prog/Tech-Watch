# TECH WATCH — Testing Guide

## Running Automated Tests

```bash
npm run typecheck   # Strict TypeScript checking
npm run lint        # ESLint
npm test            # Vitest unit & integration tests
npm run build       # Production Next.js build
```

## Test Suites

- `tests/unit/pipeline.test.ts` — URL canonicalization, content hashing, Jaccard near-duplicate detection, categorization, importance scoring, entity extraction.
- `tests/unit/intelligence.test.ts` — AI model pricing/quota/deprecation change detection, repository license/release diffs, explainable trend scoring, LLM JSON parsing, honest deterministic fallback, RSS XML parsing, agent keyword extraction.
- `tests/unit/security.test.ts` — SSRF/URL scheme blocking, HTML/XSS stripping, error redaction, sliding-window rate limiting, Zod validation schemas.
- `tests/integration/platform.test.ts` — SQLite reference data verification, bcryptjs hashing, user creation, autonomous research task execution, notification deduplication.

## Known External Limitations

- **GitHub Repository Search API**: Without `GITHUB_TOKEN`, unauthenticated GitHub search endpoints are aggressively rate-limited (HTTP 403). Configure `GITHUB_TOKEN` in `.env` for reliable repository velocity updates.
- **LLM Analysis**: Without `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY`, AI analysis and Q&A operate honestly in deterministic extractive/retrieval mode.
- **Email Delivery**: SMTP email delivery is optional and inactive unless `SMTP_*` environment variables are configured.

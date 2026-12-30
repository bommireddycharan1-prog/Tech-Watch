# TECH WATCH — Deployment Guide

## Production Architecture

1. **Web App**: Next.js standalone server (`node server.js` on port `3000`).
2. **Database**: PostgreSQL 15+ using `prisma/schema.postgresql.prisma`.
3. **Background Worker**: Separate process running `npx tsx src/worker/index.ts` (or external cron calling `POST /api/ingest/run` with header `x-cron-secret: $CRON_SECRET`).

## Docker Compose Deployment

```bash
cp .env.example .env
# Set strong SESSION_SECRET, POSTGRES_PASSWORD, CRON_SECRET, and optional API keys
docker compose up -d --build
docker compose exec web npx prisma db push --schema=prisma/schema.postgresql.prisma
docker compose exec web npm run db:seed
```

## Required Production Environment Variables

- `DATABASE_URL` — PostgreSQL connection string.
- `SESSION_SECRET` — Cryptographically strong random secret (minimum 32 chars).
- `APP_URL` — Public HTTPS origin of the deployment.
- `CRON_SECRET` — Random secret if invoking `/api/ingest/run` externally.

## Optional Environment Variables

- `ADMIN_EMAIL` & `ADMIN_PASSWORD` — Bootstrap initial admin during `npm run db:seed`.
- `AI_PROVIDER` (`none` | `openai` | `anthropic` | `gemini`), `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` (or provider-specific `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`).
- `GITHUB_TOKEN` — Raises GitHub REST API rate limit from 60 to 5,000 req/hr.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` — Optional email notifications.

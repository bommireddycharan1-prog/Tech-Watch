# TECH WATCH — API Documentation

All API endpoints return JSON. Errors follow `{ "error": string, "details"?: object }`. Mutating endpoints enforce same-origin checks (`verifyOrigin`).

## Public & Read Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Database latency, counts, and AI provider status |
| `GET` | `/api/dashboard` | KPI stats, daily briefing, feed, trending models/repos/signals, category distribution |
| `GET` | `/api/briefing` | Today's daily intelligence briefing |
| `GET` | `/api/articles` | Filtered news feed (`q`, `category`, `importance`, `source`, `company`, `sort`, `page`, `limit`) |
| `GET` | `/api/articles/[id]` | Single article detail with analyses and related articles |
| `POST` | `/api/articles/[id]/analyze` | Run AI or deterministic source-grounded analysis |
| `POST` | `/api/articles/[id]/read` | Track reading history when authenticated |
| `GET` | `/api/ai-models` | AI models catalog (`q`, `category`, `provider`, `free`, `openSource`, `sort`, `page`) |
| `GET` | `/api/ai-models/compare?ids=a,b` | Side-by-side comparison of 1–5 models |
| `GET` | `/api/products` | Product launches (`q`, `category`, `pricing`) |
| `GET` | `/api/repositories` | GitHub repositories (`q`, `language`, `trending`, `sort`) |
| `GET` | `/api/companies` | Tracked companies list and follow state |
| `GET` | `/api/companies/[slug]` | Company profile, timeline, linked models, products, relationships |
| `GET` | `/api/future-radar` | Explainable trend observations and recent arXiv papers |
| `GET` | `/api/knowledge-graph` | Knowledge graph nodes and evidence-backed edges (`q`, `type`) |
| `GET` | `/api/evolution` | Historical field changes (`entityType`, `changeType`) |
| `GET` | `/api/risk-radar` | Security CVEs & advisories (`q`, `severity`, `category`) |
| `GET` | `/api/opportunities` | Signal-based opportunity hypotheses |
| `GET` | `/api/search?q=&type=ALL` | Unified cross-entity search |
| `POST` | `/api/research` | Grounded Q&A with citations (`{ question, sessionId? }`) |

## Authentication

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Create user account (rate limited) |
| `POST` | `/api/auth/login` | Sign in and set HttpOnly session cookie |
| `POST` | `/api/auth/logout` | Revoke DB session and clear cookie |
| `GET` | `/api/auth/me` | Current user, preferences, unread notification count |
| `POST` | `/api/auth/reset-request` | Issue password reset token |
| `POST` | `/api/auth/reset-confirm` | Consume reset token and update password |
| `POST` | `/api/auth/change-password` | Change password (authenticated) |

## Authenticated Workspace (User-Isolated)

| Method | Path | Description |
|---|---|---|
| `GET/POST/DELETE` | `/api/bookmarks` | Manage saved items & view reading history |
| `GET/POST/DELETE` | `/api/watchlists` | Manage followed entities & view following feed |
| `POST` | `/api/companies/[slug]/follow` | Toggle follow state for a company |
| `GET/POST` | `/api/agents` | List or create autonomous research tasks |
| `PATCH/DELETE` | `/api/agents/[id]` | Update, pause/resume, or delete a research task |
| `POST` | `/api/agents/[id]/run` | Manually execute a research task |
| `GET/DELETE` | `/api/research/sessions` | Manage saved research conversations |
| `GET` | `/api/notifications` | List alerts & unread count |
| `POST` | `/api/notifications/mark-read` | Mark one (`{ id }`) or all (`{ all: true }`) read |
| `GET/PATCH` | `/api/preferences` | Read or update user theme & notification preferences |

## Admin & Cron (Strictly RBAC Protected)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/admin/overview` | System KPIs, AI status, recent ingestion runs, audit logs |
| `GET/PATCH` | `/api/admin/users` | Manage users, roles, active status |
| `GET/POST/PATCH/DELETE` | `/api/admin/sources` | Manage data sources & schedules |
| `POST` | `/api/products` | Create product launch record |
| `POST` | `/api/ingest/run` | Trigger ingestion (`ADMIN` cookie or `x-cron-secret` header) |

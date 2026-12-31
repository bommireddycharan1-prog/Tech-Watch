# TECH WATCH MAX — Complete Project Audit

## 1. Project Overview
**TECH WATCH MAX** is a full-stack Global Technology Intelligence & Research SaaS Platform built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Prisma ORM** (supporting both **SQLite** local dev and **TiDB Cloud Serverless MySQL** in production on Render).

- **Tagline:** Monitor the Present. Understand the Changes. Discover the Future.
- **Repository:** `https://github.com/bommireddycharan1-prog/Tech-Watch` (`main`)
- **Live Hosting:** Render Web Service (`https://tech-watch-lwo7.onrender.com`)
- **Automated Scheduler:** `cron-job.org` (`POST /api/ingest/run` every 5 min with `x-cron-secret`, returning `202 Accepted` in < 2s)

---

## 2. Architecture Overview
```
Browser / PWA (Desktop & Mobile)
  ├── Next.js 15 App Router UI (19 feature pages + 3 auth pages)
  ├── TechBot Voice Assistant (Gemini Live WS + Web Speech + AEC VAD barge-in)
  ├── Service Worker (/sw.js) + Manifest (/manifest.json) + Web Push
  └── Global Scroll Lock + Theme System (Dark Carbon Slate / Light Crisp Paper)
          │
          ▼
Next.js Route Handlers (43 REST endpoints)
  ├── Auth (bcrypt, JOSE JWT cookies, Resend 6-digit OTP)
  ├── AI Multi-Key Pool (AES-256-GCM encrypted DB keys, strict per-purpose routing)
  ├── Live Article Fetcher (SSRF-guarded HTML + Jina Reader fallback, 28k chars)
  ├── TinyFish Live Web Search + Google News RSS fallback
  ├── Source Ingestion Pipeline (RSS, GitHub API, arXiv, HN, OpenRouter, Advisories)
  ├── 48h Automatic Retention Engine (keeps bookmarked/saved news, latest 20 alerts)
  └── Admin Console & Audit Logging
          │
          ▼
Prisma ORM (34 Models)
  ├── Local: SQLite (prisma/schema.prisma)
  └── Production: TiDB Cloud Starter MySQL (prisma/schema.tidb.prisma)
```

---

## 3. Technology Stack
- **Frontend:** Next.js `15.5.31`, React `19.0.0`, TypeScript `5.8.2`, Tailwind CSS `4.1.3`, Lucide React `0.487.0`, Recharts `2.15.2`, `clsx`, `tailwind-merge`
- **Backend:** Next.js App Router API routes, Zod `3.24.2`, JOSE `6.0.10`, bcryptjs `3.0.2`, `fast-xml-parser` `5.0.8`, `web-push` `4.0.0`
- **Database:** Prisma `6.6.0` (SQLite dev / TiDB Cloud MySQL prod)
- **Testing:** Vitest `3.1.1` (7 test suites, 40/40 passing)

---

## 4. Complete Source Structure Summary
- **`src/app/(app)/`**: `page.tsx` (Overview), `ai-centre`, `news`, `research`, `watchlists` (Saved News), `notifications`, `settings`, `admin`, `agents`, `companies`, `companies/[slug]`, `developers`, `evolution`, `future-radar`, `knowledge-graph`, `opportunities`, `products`, `risk-radar`, `search`
- **`src/app/`**: `login`, `register`, `reset-password`, `error.tsx`, `not-found.tsx`, `globals.css`, `layout.tsx`, `manifest.json/route.ts`, `sw.js/route.ts`, `icons/[name]/route.ts`
- **`src/app/api/`**: 43 endpoints covering auth (9), AI keys/routing/test (3), assistant/live-config (2), articles/analyze/read (4), dashboard/briefing (2), search/analyze (2), notifications/mark-read (2), push (3), admin (3), agents (3), companies (3), ai-models (2), research (2), bookmarks, watchlists, preferences, products, repositories, risk-radar, evolution, future-radar, knowledge-graph, opportunities, ingest/run, health
- **`src/components/`**: `AppShell.tsx`, `AppProviders.tsx`, `primitives.tsx`, `TechBotAssistant.tsx`, `AIKeysManager.tsx`, `MobileAppCard.tsx`, `PwaRegistrar.tsx`
- **`src/lib/`**: AI pool/adapters/crypto/parser/deterministic, pipeline (ingest, normalize, categorize, extract-entities, change-detect, trend-score, intelligence, agent-runner), source adapters (RSS, GitHub, arXiv, HN, OpenRouter, Advisories), auth, email OTP (Resend), push, retention (48h), article-fetcher, tinyfish, use-scroll-lock, commands

---

## 5. UI/UX Audit Findings (Prioritized Opportunities)
1. **Top Navigation Bar:** Missing **breadcrumb context** on nested pages (e.g. `Home / AI & Tech News` or `Companies / OpenAI`) and a **Command Palette (`⌘K`)** for instant keyboard-first navigation to any module, quick action, or search.
2. **Visual Polish & Hierarchy:** Sidebar and cards already have a solid dark carbon-slate / crisp paper foundation, but adding **subtle hairline elevation, crisp tabular numerals, unified active nav indicators, and keyboard hint badges** will elevate the experience from functional SaaS to flagship enterprise terminal.
3. **Global Page Transitions & Accessibility:** Consistent `focus-visible` outlines, reduced-motion media query support, and smooth micro-transitions on interactive surfaces.
4. **Module Data Utility:** Adding **one-click CSV export** on News/AI Models/Alerts views gives real reporting utility backed by live database records.
5. **All Existing Functionality Preserved:** Every single backend route, Prisma model, TechBot voice flow, 48h retention rule, strict AI routing, and Web Push notification flow remains 100% untouched and backward-compatible.

---

## 6. Security & Performance Observations
- **Strengths:** bcrypt hashing, JOSE JWT `HttpOnly` cookies, origin checks (`verifyOrigin`), AES-256-GCM encryption for stored API keys, SSRF-guarded article fetcher blocking private IPs/localhost, `Permissions-Policy: microphone=(self)`, admin RBAC enforced server-side.
- **Performance:** `cron-job.org` returns `202` in < 2s; ephemeral Article Analysis avoids bloating TiDB; 48h auto-cleanup + 20-alert cap keeps database queries fast and storage lean.
- **Scroll Containment:** Global reference-counted `useScrollLock` prevents background scrolling behind modals and the mobile sidebar drawer.

---

## 7. Frontend Transformation Roadmap
1. **Design System Tokens (`globals.css` + `primitives.tsx`)**: Add `focus-visible` rings, `tabular-nums`, refined elevation shadows, and `prefers-reduced-motion` support.
2. **Command Palette (`⌘K`) Component (`CommandPalette.tsx`)**: Keyboard-navigable launcher for all 19 modules, theme toggle, instant global search, and quick actions.
3. **Enhanced `AppShell.tsx`**: Add live **Breadcrumb navigation**, `⌘K` Command Palette trigger, and polished sidebar visual hierarchy.
4. **Dashboard Refinement (`src/app/(app)/page.tsx`)**: Crisp executive KPI formatting with `tabular-nums`, subtle hover elevation, and clear quick-action flow.
5. **CSV Export Utility (`src/lib/export-csv.ts`)**: Safe client-side CSV export for real loaded intelligence records.
6. **Final QA & Documentation**: Full `typecheck`, `lint`, `test` (40/40), `build` (39/39 routes), and delivery reports.

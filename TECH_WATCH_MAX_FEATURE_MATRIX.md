# TECH WATCH MAX — Feature Matrix

| # | Feature | Frontend Route | Backend API | Status | Notes |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | Overview Dashboard (Top 10 News, Stats, Charts, Trends) | `/` | `/api/dashboard`, `/api/briefing` | **Fully Implemented** | Auto-refresh + 48h cleanup, real DB AI status badge |
| 2 | Global Tech News Centre (13 Categories, Filters) | `/news` | `/api/articles` | **Fully Implemented** | Ephemeral ChatGPT-style live Analyze (28k chars + Jina fallback) + per-section voice |
| 3 | Saved News & Watchlists | `/watchlists` | `/api/bookmarks`, `/api/watchlists` | **Fully Implemented** | Saved forever until unsaved; unsave purges expired DB rows |
| 4 | AI Intelligence Centre (Models & Compare) | `/ai-centre` | `/api/ai-models`, `/api/ai-models/compare` | **Fully Implemented** | Live OpenRouter catalog tracking |
| 5 | Global Search + TinyFish Live Fallback | `/search` | `/api/search`, `/api/search/analyze` | **Fully Implemented** | Auto-triggers TinyFish on 0 DB hits + Analyze modal with voice |
| 6 | Product & Launch Tracker | `/products` | `/api/products` | **Fully Implemented** | Real launch tracking |
| 7 | Developer Intelligence Hub (GitHub) | `/developers` | `/api/repositories` | **Fully Implemented** | Official GitHub API |
| 8 | Company Intelligence Tracker (13+ orgs) | `/companies`, `/companies/[slug]` | `/api/companies`, `/follow` | **Fully Implemented** | Follow/unfollow + timelines |
| 9 | Future Radar (Emerging Tech Signals) | `/future-radar` | `/api/future-radar` | **Fully Implemented** | Explainable trend scoring |
| 10 | Technology Relationship Map | `/knowledge-graph` | `/api/knowledge-graph` | **Fully Implemented** | Evidence-backed graph |
| 11 | Technology Evolution Tracker | `/evolution` | `/api/evolution` | **Fully Implemented** | Historical change diffs |
| 12 | Technology Risk Radar (CVEs & Advisories) | `/risk-radar` | `/api/risk-radar` | **Fully Implemented** | Authoritative security advisories |
| 13 | Opportunity Detector | `/opportunities` | `/api/opportunities` | **Fully Implemented** | Labeled hypothesis opportunities |
| 14 | AI Research Engine | `/research` | `/api/research`, `/sessions` | **Fully Implemented** | Cited synthesis from collected DB |
| 15 | Autonomous Research Agents | `/agents` | `/api/agents`, `/[id]`, `/[id]/run` | **Fully Implemented** | Natural-language monitoring tasks |
| 16 | Alert Centre & Mobile Push | `/notifications` | `/api/notifications`, `/api/push/*` | **Fully Implemented** | 2-line What/Why alerts for every new article; latest 20 / 48h auto-cleanup |
| 17 | Multi-Key AI Manager & Strict Routing | `/settings` | `/api/settings/ai-keys/*`, `/ai-routing` | **Fully Implemented** | Numbered cards, eye toggle, edit, Test Key, strict per-route selector |
| 18 | PWA Install & Push Notifications | `/settings` | `/manifest.json`, `/sw.js`, `/icons/[name]` | **Fully Implemented** | Standalone app + OS push alerts |
| 19 | Admin Console | `/admin` | `/api/admin/*` | **Fully Implemented** | Server-side RBAC, sources, users, audit logs |
| 20 | TechBot Voice Assistant | Global (`AppShell`) | `/api/assistant`, `/live-config` | **Fully Implemented** | Gemini Live WS + REST fallback, barge-in (Desktop & Mobile), EN/TE, strict `"open"`/`"search for"` |
| 21 | Auth (Signup, Login, Resend 6-digit OTP, Reset) | `/login`, `/register`, `/reset-password` | `/api/auth/*` | **Fully Implemented** | Resend OTP strictly for signup & password reset |
| 22 | Automated 5-Min Ingestion & 48h Retention | Headless | `/api/ingest/run` (`202`) | **Fully Implemented** | Live on `cron-job.org` (`Successful 1.36 s`) |
| 23 | Command Palette (`⌘K`) | Global (`AppShell`) | Client-side route & action launcher | **Planned (Phase 3)** | Instant keyboard navigation, search & quick actions |
| 24 | Live Breadcrumbs | Global (`AppShell`) | Derived from pathname | **Planned (Phase 3)** | Clear orientation on all nested routes |
| 25 | CSV Export Utility | `/news`, `/notifications` | Client-side export | **Planned (Phase 6)** | Export real loaded records cleanly |

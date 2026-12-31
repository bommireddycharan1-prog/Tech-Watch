# TECH WATCH MAX — UI/UX Transformation Roadmap

## Goals
Elevate TECH WATCH MAX from a strong functional platform into a cohesive, keyboard-first, flagship enterprise technology intelligence workspace — while preserving **100%** of existing APIs, security, database models, TechBot voice controls, and retention rules.

## Milestones
1. **Milestone 1 — Design System Hardening**
   - Add crisp `focus-visible` keyboard rings, `tabular-nums` helper class, refined dark/light surface variables, and `prefers-reduced-motion` accessibility rules in `src/app/globals.css`.
2. **Milestone 2 — Command Palette (`⌘K` / `Ctrl+K`)**
   - Build `src/components/layout/CommandPalette.tsx`: instant search & jump to all 19 modules, toggle Dark/Light theme, run quick global search (`Enter`), arrow-key navigation, `Escape` to close, automatic scroll lock via `useScrollLock`.
3. **Milestone 3 — Upgraded Application Shell (`AppShell.tsx`)**
   - Add live contextual **Breadcrumb navigation** on inner pages.
   - Hook top search/shortcut trigger to open the **Command Palette** cleanly.
   - Preserve mobile drawer scroll lock, compact TechBot bar clearance, and clean sidebar grouping.
4. **Milestone 4 — Real Data CSV Export Utility (`src/lib/export-csv.ts`)**
   - Wire safe, formula-injection-guarded CSV export onto **AI & Tech News (`/news`)** and **Alert Centre (`/notifications`)** so users can export real loaded intelligence reports in one click.
5. **Milestone 5 — QA & Delivery Reports**
   - Verify `typecheck`, `lint`, `test` (40/40), and `build` (39/39 routes), then generate `TECH_WATCH_MAX_IMPLEMENTATION_REPORT.md` and `TECH_WATCH_MAX_TESTING_REPORT.md`.

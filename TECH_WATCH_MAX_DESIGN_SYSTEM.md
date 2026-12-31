# TECH WATCH MAX — Design System

## Design Principles
1. **Editorial Clarity Over Neon Noise** — High-contrast typography, hairline borders, and disciplined signal colors inspired by financial & research terminals.
2. **Information Density With Breathing Room** — Clear typographic hierarchy (`tabular-nums` for metrics, timestamps, counts) so data scans effortlessly.
3. **Keyboard-First & Mobile-Safe** — Instant `⌘K` Command Palette, clear `focus-visible` states, `prefers-reduced-motion` respect, and global scroll locking behind overlays.

## Color Tokens (`src/app/globals.css`)
| Token | Dark Theme (Carbon Slate) | Light Theme (Crisp Paper) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0c0f14` | `#f6f7f9` | Application viewport background |
| `--bg-sidebar` | `#10141b` | `#ffffff` | Sidebar & sticky header surface |
| `--bg-surface` | `#141922` | `#ffffff` | Cards, panels, modals |
| `--bg-surface-hover` | `#1b222e` | `#f0f2f5` | Interactive hover states |
| `--border-subtle` | `rgba(226,232,240,0.085)` | `rgba(15,23,42,0.08)` | Hairline dividers & card borders |
| `--border-strong` | `rgba(226,232,240,0.16)` | `rgba(15,23,42,0.16)` | Active/focused borders |
| `--text-primary` | `#f4f6f8` | `#111827` | Headings & primary copy |
| `--text-secondary` | `#a1aab8` | `#4b5563` | Descriptions & metadata |
| `--text-muted` | `#6c7687` | `#6b7280` | Subtle labels & hints |
| `--accent-primary` | `#2563eb` | `#1d4ed8` | Primary actions & active indicators |
| `--accent-emerald` | `#10b981` | `#059669` | Healthy status, active AI, success |
| `--accent-amber` | `#d97706` | `#b45309` | Warnings, pricing changes, fallbacks |
| `--accent-rose` | `#e11d48` | `#be123c` | Critical alerts & destructive actions |

## Reusable Primitives (`src/components/ui/primitives.tsx`)
- `Button`, `Card`, `Badge`, `Input`, `Select`, `PageHeader`, `EmptyState`, `Skeleton`, `Modal` (with global `useScrollLock`).
- **New:** `CommandPalette` (`src/components/layout/CommandPalette.tsx`), `exportToCsv` (`src/lib/export-csv.ts`).

## Accessibility
- Global `:focus-visible` ring styling.
- `@media (prefers-reduced-motion: reduce)` support.
- Semantic HTML landmarks, ARIA labels on icon buttons, keyboard navigation (`⌘K`, `↑`/`↓`, `Enter`, `Escape`).

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Bookmark,
  Bot,
  Brain,
  Building2,
  Code2,
  CornerDownLeft,
  GitCompare,
  LayoutDashboard,
  Lightbulb,
  Moon,
  Network,
  Newspaper,
  Package,
  Radar,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { useScrollLock } from "@/lib/use-scroll-lock";
import { useApp } from "@/components/providers/AppProviders";

interface CommandItem {
  id: string;
  label: string;
  group: "Pages" | "AI Companies" | "Actions";
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useScrollLock(open);
  const router = useRouter();
  const { theme, toggleTheme, user } = useApp();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };

    const list: CommandItem[] = [
      { id: "p-home", label: "Overview Dashboard", group: "Pages", hint: "/", icon: LayoutDashboard, onSelect: go("/") },
      { id: "p-news", label: "AI & Tech News", group: "Pages", hint: "/news", icon: Newspaper, onSelect: go("/news") },
      { id: "p-saved", label: "Saved News & Watchlists", group: "Pages", hint: "/watchlists", icon: Bookmark, onSelect: go("/watchlists") },
      { id: "p-ai", label: "AI Models Centre", group: "Pages", hint: "/ai-centre", icon: Brain, onSelect: go("/ai-centre") },
      { id: "p-research", label: "Research Engine", group: "Pages", hint: "/research", icon: Sparkles, onSelect: go("/research") },
      { id: "p-alerts", label: "Alerts & Notifications", group: "Pages", hint: "/notifications", icon: Bell, onSelect: go("/notifications") },
      { id: "p-search", label: "Global Search (TinyFish fallback)", group: "Pages", hint: "/search", icon: Search, onSelect: go("/search") },
      { id: "p-products", label: "Product Tracker", group: "Pages", hint: "/products", icon: Package, onSelect: go("/products") },
      { id: "p-dev", label: "Developer Hub (GitHub)", group: "Pages", hint: "/developers", icon: Code2, onSelect: go("/developers") },
      { id: "p-comp", label: "All Companies", group: "Pages", hint: "/companies", icon: Building2, onSelect: go("/companies") },
      { id: "p-future", label: "Future Radar", group: "Pages", hint: "/future-radar", icon: Radar, onSelect: go("/future-radar") },
      { id: "p-graph", label: "Relationship Map", group: "Pages", hint: "/knowledge-graph", icon: Network, onSelect: go("/knowledge-graph") },
      { id: "p-evo", label: "Evolution Tracker", group: "Pages", hint: "/evolution", icon: GitCompare, onSelect: go("/evolution") },
      { id: "p-risk", label: "Risk Radar (CVEs)", group: "Pages", hint: "/risk-radar", icon: ShieldAlert, onSelect: go("/risk-radar") },
      { id: "p-opp", label: "Opportunities", group: "Pages", hint: "/opportunities", icon: Lightbulb, onSelect: go("/opportunities") },
      { id: "p-agents", label: "Research Agents", group: "Pages", hint: "/agents", icon: Bot, onSelect: go("/agents") },
      { id: "p-settings", label: "Settings & AI Keys", group: "Pages", hint: "/settings", icon: Settings, onSelect: go("/settings") },

      { id: "c-openai", label: "OpenAI", group: "AI Companies", hint: "/companies/openai", icon: Building2, onSelect: go("/companies/openai") },
      { id: "c-anthropic", label: "Claude / Anthropic", group: "AI Companies", hint: "/companies/anthropic", icon: Building2, onSelect: go("/companies/anthropic") },
      { id: "c-nvidia", label: "NVIDIA", group: "AI Companies", hint: "/companies/nvidia", icon: Building2, onSelect: go("/companies/nvidia") },
      { id: "c-google", label: "Google Gemini", group: "AI Companies", hint: "/companies/google", icon: Building2, onSelect: go("/companies/google") },
      { id: "c-groq", label: "Groq", group: "AI Companies", hint: "/companies/groq", icon: Building2, onSelect: go("/companies/groq") },

      {
        id: "a-theme",
        label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`,
        group: "Actions",
        hint: "Theme",
        icon: theme === "dark" ? Sun : Moon,
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
    ];

    if (user?.role === "ADMIN") {
      list.push({
        id: "p-admin",
        label: "Admin Console",
        group: "Pages",
        hint: "/admin",
        icon: ShieldCheck,
        onSelect: go("/admin"),
      });
    }

    return list;
  }, [onClose, router, theme, toggleTheme, user?.role]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const matches = items.filter(
      (it) => it.label.toLowerCase().includes(q) || (it.hint && it.hint.toLowerCase().includes(q)) || it.group.toLowerCase().includes(q)
    );
    // Always offer direct Global Search (with TinyFish fallback) for any typed query
    matches.push({
      id: "a-search-now",
      label: `Search TECH WATCH & TinyFish for "${query.trim()}"`,
      group: "Actions",
      hint: "Enter",
      icon: Search,
      onSelect: () => {
        onClose();
        router.push(`/search?q=${encodeURIComponent(query.trim())}`);
      },
    });
    return matches;
  }, [items, onClose, query, router]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % Math.max(1, filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4 bg-black/65 backdrop-blur-sm overscroll-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl tw-surface rounded-2xl overflow-hidden shadow-2xl border border-[var(--border-strong)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 tw-text-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, company, or search news…"
            className="flex-1 bg-transparent text-sm tw-text-primary placeholder:tw-text-muted focus:outline-none"
          />
          <kbd className="text-[10px] font-mono tw-text-muted border border-[var(--border-subtle)] rounded px-1.5 py-0.5">
            ESC
          </kbd>
        </div>

        <ul className="max-h-[55vh] overflow-y-auto overscroll-contain p-2 space-y-0.5">
          {filtered.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIndex;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition cursor-pointer ${
                    active
                      ? "bg-blue-600/15 text-blue-400"
                      : "tw-text-secondary hover:bg-[var(--bg-surface-hover)] hover:tw-text-primary"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] font-mono tw-text-muted shrink-0">
                    {item.hint && <span>{item.hint}</span>}
                    {active && <CornerDownLeft className="w-3 h-3 text-blue-400" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

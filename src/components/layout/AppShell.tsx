"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Bookmark,
  Bot,
  Brain,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Compass,
  GitCompare,
  LayoutDashboard,
  Lightbulb,
  LogIn,
  LogOut,
  Menu,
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
  User,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";
import { useScrollLock } from "@/lib/use-scroll-lock";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { TechBotAssistant } from "@/components/assistant/TechBotAssistant";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const CORE_NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/ai-centre", label: "AI Models", icon: Brain },
  { href: "/news", label: "AI & Tech News", icon: Newspaper },
  { href: "/watchlists", label: "Saved News", icon: Bookmark },
  { href: "/research", label: "Research Engine", icon: Sparkles },
  { href: "/notifications", label: "Alerts", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/admin", label: "Admin Console", icon: ShieldCheck, adminOnly: true },
];

const MORE_NAV: NavItem[] = [
  { href: "/companies/openai", label: "OpenAI", icon: Building2 },
  { href: "/companies/anthropic", label: "Claude / Anthropic", icon: Building2 },
  { href: "/companies/nvidia", label: "NVIDIA", icon: Building2 },
  { href: "/companies/google", label: "Google Gemini", icon: Building2 },
  { href: "/companies/groq", label: "Groq", icon: Building2 },
  { href: "/search", label: "Global Search", icon: Search },
  { href: "/products", label: "Product Tracker", icon: Package },
  { href: "/developers", label: "Developer Hub", icon: Code2 },
  { href: "/companies", label: "All Companies", icon: Building2 },
  { href: "/future-radar", label: "Future Radar", icon: Radar },
  { href: "/knowledge-graph", label: "Relationship Map", icon: Network },
  { href: "/evolution", label: "Evolution Tracker", icon: GitCompare },
  { href: "/risk-radar", label: "Risk Radar", icon: ShieldAlert },
  { href: "/opportunities", label: "Opportunities", icon: Lightbulb },
  { href: "/agents", label: "Research Agents", icon: Bot },
  { href: "/watchlists", label: "Watchlists & Saved", icon: Bookmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, user, unreadCount, refreshAuth, toast } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useScrollLock(mobileOpen);
  const [searchQuery, setSearchQuery] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const breadcrumbs = useMemo(() => {
    if (!pathname || pathname === "/") return [];
    const parts = pathname.split("/").filter(Boolean);
    return parts.map((seg, i) => ({
      href: "/" + parts.slice(0, i + 1).join("/"),
      label: seg
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
    }));
  }, [pathname]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
    else router.push("/search");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshAuth();
    toast({ type: "info", title: "Signed out successfully" });
    router.push("/");
  };

  const SidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className={cn("flex items-center gap-3 h-16 px-4 border-b border-[var(--border-subtle)] shrink-0", collapsed && "justify-center px-2")}>
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 via-blue-600 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/30 ring-1 ring-white/20 shrink-0">
            <Activity className="w-4.5 h-4.5 text-white stroke-[2.5]" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-sm font-extrabold tracking-tight tw-text-primary">
                  TECH <span className="text-blue-400">WATCH</span>
                </span>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-gradient-to-r from-blue-500/20 to-cyan-500/20 text-cyan-400 border border-cyan-500/30 leading-none">
                  MAX
                </span>
              </div>
              <div className="text-[10px] font-mono tw-text-muted tracking-widest mt-1 truncate">
                INTELLIGENCE OS
              </div>
            </div>
          )}
        </Link>
      </div>

      {/* Simplified Nav links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4">
        <div>
          {!collapsed && (
            <p className="px-2.5 mb-1.5 text-[10px] font-mono uppercase tracking-widest tw-text-muted">
              Core AI Focus
            </p>
          )}
          <ul className="space-y-0.5">
            {CORE_NAV.filter((it) => !it.adminOnly || user?.role === "ADMIN").map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 relative",
                      collapsed && "justify-center px-2",
                      active
                        ? "bg-gradient-to-r from-blue-600/20 via-blue-600/10 to-transparent text-blue-400 border border-blue-500/30 shadow-sm shadow-blue-950/30"
                        : "tw-text-secondary hover:bg-[var(--bg-surface-hover)] hover:tw-text-primary border border-transparent"
                    )}
                  >
                    {active && !collapsed && (
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-gradient-to-b from-blue-400 to-cyan-400" />
                    )}
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && item.href === "/notifications" && unreadCount > 0 && (
                      <span className="ml-auto px-1.5 py-0.5 text-[10px] font-mono rounded-full bg-rose-500 text-white leading-none">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <button
            onClick={() => setShowMore((s) => !s)}
            className={cn(
              "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-mono uppercase tracking-widest tw-text-muted hover:tw-text-primary transition cursor-pointer",
              collapsed && "justify-center"
            )}
          >
            {!collapsed && <span>All Modules ({MORE_NAV.length})</span>}
            {showMore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {showMore && (
            <ul className="space-y-0.5 mt-1">
              {MORE_NAV.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12px] font-medium transition",
                        collapsed && "justify-center px-2",
                        active
                          ? "bg-blue-600/15 text-blue-400 border border-blue-500/25"
                          : "tw-text-secondary hover:bg-[var(--bg-surface-hover)] hover:tw-text-primary border border-transparent"
                      )}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </nav>

      {/* Collapse Toggle (desktop) */}
      <div className="hidden lg:flex items-center justify-between px-3 py-2.5 border-t border-[var(--border-subtle)]">
        {!collapsed && (
          <div className="flex items-center gap-1.5 text-[11px] tw-text-muted">
            <Compass className="w-3.5 h-3.5 text-emerald-400" />
            <span>Live Intelligence</span>
          </div>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)] tw-text-secondary cursor-pointer ml-auto"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex tw-canvas">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 tw-sidebar sticky top-0 h-screen transition-all duration-200 z-30",
          collapsed ? "w-[68px]" : "w-[244px]"
        )}
      >
        {SidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex overscroll-none">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm touch-none" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] tw-sidebar h-full z-10 shadow-2xl overflow-y-auto overscroll-contain">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)] tw-text-secondary"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/85 backdrop-blur-md">
          <button
            onClick={() => setMobileOpen(true)}
            className="lg:hidden p-2 rounded-lg hover:bg-[var(--bg-surface-hover)] tw-text-secondary"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Search bar */}
          <form onSubmit={handleGlobalSearch} className="flex-1 max-w-md relative">
            <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search…"
              className="sm:hidden w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm tw-text-primary placeholder:tw-text-muted focus:outline-none focus:border-blue-500/60 transition"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search AI models, news, repos, companies…"
              className="hidden sm:block w-full h-9 pl-9 pr-14 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm tw-text-primary placeholder:tw-text-muted focus:outline-none focus:border-blue-500/60 transition"
            />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-0.5 absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono tw-text-muted hover:tw-text-primary border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded px-1.5 py-0.5 transition cursor-pointer"
              title="Open Command Palette (Ctrl+K)"
            >
              ⌘K
            </button>
          </form>

          <div className="ml-auto flex items-center gap-2">
            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl hover:bg-[var(--bg-surface-hover)] tw-text-secondary hover:tw-text-primary transition cursor-pointer"
              aria-label="Toggle color theme"
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <Link
              href="/notifications"
              className="relative p-2 rounded-xl hover:bg-[var(--bg-surface-hover)] tw-text-secondary hover:tw-text-primary transition"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
              )}
            </Link>

            {/* User profile / Auth */}
            {user ? (
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen((o) => !o)}
                  className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-[11px] font-bold text-white">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <span className="hidden sm:inline text-xs font-medium tw-text-primary max-w-[120px] truncate">
                    {user.name}
                  </span>
                </button>
                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 tw-surface rounded-2xl p-2 shadow-2xl z-40">
                    <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                      <p className="text-xs font-semibold tw-text-primary truncate">{user.name}</p>
                      <p className="text-[11px] tw-text-muted truncate">{user.email}</p>
                      <span className="inline-block mt-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">
                        {user.role}
                      </span>
                    </div>
                    <Link
                      href="/watchlists"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs tw-text-secondary hover:bg-[var(--bg-surface-hover)] hover:tw-text-primary"
                    >
                      <Bookmark className="w-3.5 h-3.5" /> Watchlists & Saved
                    </Link>
                    <Link
                      href="/settings"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs tw-text-secondary hover:bg-[var(--bg-surface-hover)] hover:tw-text-primary"
                    >
                      <User className="w-3.5 h-3.5" /> Preferences
                    </Link>
                    {user.role === "ADMIN" && (
                      <Link
                        href="/admin"
                        className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-blue-400 hover:bg-[var(--bg-surface-hover)]"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Admin Console
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-rose-400 hover:bg-rose-500/10 cursor-pointer mt-1"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-5 pb-24 sm:pb-8 max-w-[1440px] w-full mx-auto">
          {breadcrumbs.length > 0 && (
            <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs tw-text-muted">
              <Link href="/" className="hover:tw-text-primary transition">Overview</Link>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.href}>
                  <ChevronRight className="w-3 h-3 opacity-50" />
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="tw-text-secondary font-medium">{crumb.label}</span>
                  ) : (
                    <Link href={crumb.href} className="hover:tw-text-primary transition">
                      {crumb.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          )}
          {children}
        </main>

        {/* Subtle Footer */}
        <footer className="border-t border-[var(--border-subtle)] px-4 sm:px-6 lg:px-8 py-4 text-xs tw-text-muted flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="tw-text-secondary">TECH WATCH</strong> — Monitor the Present. Understand the Changes. Discover the Future.
          </span>
          <span className="font-mono text-[11px]">
            Real public intelligence · Transparent source attribution
          </span>
        </footer>
      </div>
      {/* Global Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      {/* Global Floating Voice AI Robot Assistant (visible on EVERY page) */}
      <TechBotAssistant />
    </div>
  );
}

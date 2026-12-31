"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Brain,
  Code2,
  ExternalLink,
  Flame,
  Package,
  Radar,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  TrendingUp,
  Database,
  Clock,
  GitCompare,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import { Badge, Button, Card, EmptyState, Skeleton, StatCard } from "@/components/ui/primitives";
import { formatContextWindow, formatNumber, formatPricePerMillion, formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface DashboardData {
  stats: {
    totalDevelopments: number;
    newToday: number;
    activeSources: number;
    aiModels: number;
    productLaunches: number;
    trendingRepositories: number;
    emergingTechnologies: number;
    importantAlerts: number;
  };
  latestArticles: Array<{
    id: string;
    title: string;
    summary: string;
    sourceName: string;
    canonicalUrl: string;
    publishedAt: string;
    collectedAt: string;
    importance: string;
    aiStatus: string;
    tags: string[];
    category: { slug: string; name: string; color: string | null } | null;
    company: { slug: string; name: string } | null;
  }>;
  trending: {
    repositories: Array<{
      id: string;
      fullName: string;
      description: string | null;
      language: string | null;
      stars: number;
      url: string;
    }>;
    models: Array<{
      id: string;
      name: string;
      provider: string;
      category: string;
      contextWindow: number | null;
      inputPricePerM: number | null;
      hasFreeTier: boolean;
      docsUrl: string | null;
    }>;
    trends: Array<{
      id: string;
      name: string;
      category: string;
      trendScore: number;
      confidence: string;
      signalCount: number;
    }>;
    companies: Array<{
      slug: string;
      name: string;
      category: string;
      logoColor: string;
      _count: { articles: number; models: number; products: number };
    }>;
  };
  categoryDistribution: Array<{ slug: string; name: string; color: string; count: number }>;
  latestRisks: Array<{
    id: string;
    title: string;
    severity: string;
    sourceName: string;
    advisoryUrl: string | null;
    publishedAt: string;
  }>;
  recentChanges: Array<{
    id: string;
    entityName: string;
    field: string;
    previousValue: string | null;
    newValue: string | null;
    impact: string;
    detectedAt: string;
  }>;
  briefing: {
    briefingDate: string;
    title: string;
    executiveSummary: string;
    generationMethod: string;
    itemCount: number;
    sections: Array<{
      title: string;
      items: Array<{ label: string; meta: string; url: string | null; type: string }>;
    }>;
  } | null;
  aiStatus: {
    configured: boolean;
    activeProvider: string;
    model: string | null;
  };
}

export default function DashboardPage() {
  const { user, toast } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [ingesting, setIngesting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) setData((await res.json()) as DashboardData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleIngest = async () => {
    setIngesting(true);
    try {
      const res = await fetch("/api/ingest/run", { method: "POST" });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          type: "warning",
          title: "Ingestion requires Admin",
          message: err.error || "Sign in as an administrator or run `npm run ingest` from CLI.",
        });
        return;
      }
      const outcome = (await res.json()) as {
        totals: { created: number; updated: number; failed: number };
      };
      toast({
        type: "success",
        title: "Live intelligence refreshed",
        message: `${outcome.totals.created} new, ${outcome.totals.updated} updated (${outcome.totals.failed} source errors).`,
      });
      await load();
    } finally {
      setIngesting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 w-full" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  const stats = data?.stats;
  const shortCatLabel = (slug: string, name: string) => {
    const map: Record<string, string> = {
      "artificial-intelligence": "AI",
      cybersecurity: "Security",
      "software-development": "Software Dev",
      "cloud-computing": "Cloud",
      "science-and-research": "Science",
      "enterprise-technology": "Enterprise",
      "emerging-technologies": "Emerging Tech",
      "space-technology": "Space Tech",
      "gaming-technology": "Gaming Tech",
    };
    return map[slug] || name;
  };
  const chartData = (data?.categoryDistribution || [])
    .filter((c) => c.count > 0)
    .slice(0, 8)
    .map((c) => ({
      name: shortCatLabel(c.slug, c.name),
      count: c.count,
      color: c.color,
    }));

  const importanceTone = (lvl: string) =>
    lvl === "CRITICAL" ? "rose" : lvl === "HIGH" ? "amber" : lvl === "LOW" ? "neutral" : "blue";

  return (
    <div className="space-y-6">
      {/* Executive Hero */}
      <section className="tw-gradient-hero rounded-2xl p-6 sm:p-8 border border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="cyan">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Global Technology Intelligence
            </Badge>
            <Badge tone={data?.aiStatus.configured ? "emerald" : "amber"}>
              {data?.aiStatus.configured
                ? `AI: ${data.aiStatus.activeProvider.toUpperCase()} (${data.aiStatus.model})`
                : "AI Provider: Inactive (Add key in Settings)"}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight tw-text-primary">
            Monitor the Present. Understand the Changes.{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-300">
              Discover the Future.
            </span>
          </h1>
          <p className="text-sm tw-text-secondary">
            Real-time intelligence collected from official AI labs, GitHub API, arXiv, security advisories, and public model catalogs — with zero fabricated data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link href="/research">
            <Button size="lg">
              <Sparkles className="w-4 h-4" /> Ask Research Engine
            </Button>
          </Link>
          {user?.role === "ADMIN" && (
            <Button variant="secondary" size="lg" onClick={handleIngest} disabled={ingesting}>
              <RefreshCw className={`w-4 h-4 ${ingesting ? "animate-spin" : ""}`} />
              {ingesting ? "Collecting…" : "Run Live Ingestion"}
            </Button>
          )}
        </div>
      </section>

      {/* Core AI Focus Quick Bar */}
      <section className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider tw-text-muted mr-1">
          Quick Focus:
        </span>
        {[
          { label: "OpenAI / Sam Altman", href: "/companies/openai", tone: "emerald" },
          { label: "Claude / Safety", href: "/companies/anthropic", tone: "amber" },
          { label: "NVIDIA", href: "/companies/nvidia", tone: "cyan" },
          { label: "Google Gemini", href: "/companies/google", tone: "blue" },
          { label: "Groq", href: "/companies/groq", tone: "rose" },
          { label: "AI Safety & Doomsday", href: "/search?q=safety", tone: "violet" },
        ].map((f) => (
          <Link key={f.href} href={f.href}>
            <Badge
              tone={f.tone as "emerald" | "amber" | "cyan" | "blue" | "rose" | "violet"}
              className="px-3 py-1 text-xs hover:brightness-125 transition cursor-pointer"
            >
              {f.label}
            </Badge>
          </Link>
        ))}
      </section>

      {/* 8 Global KPIs */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
        <StatCard label="Monitored Developments" value={formatNumber(stats?.totalDevelopments)} sublabel="Deduplicated verified records" icon={<Activity className="w-4 h-4" />} tone="blue" />
        <StatCard label="Collected Today" value={formatNumber(stats?.newToday)} sublabel="Since midnight UTC/local" icon={<Clock className="w-4 h-4" />} tone="cyan" />
        <StatCard label="Active Sources" value={formatNumber(stats?.activeSources)} sublabel="Official APIs & RSS feeds" icon={<Database className="w-4 h-4" />} tone="emerald" />
        <StatCard label="AI Models Tracked" value={formatNumber(stats?.aiModels)} sublabel="Live pricing & context windows" icon={<Brain className="w-4 h-4" />} tone="violet" />
        <StatCard label="Product Launches" value={formatNumber(stats?.productLaunches)} sublabel="Detected launch announcements" icon={<Package className="w-4 h-4" />} tone="blue" />
        <StatCard label="Trending Repositories" value={formatNumber(stats?.trendingRepositories)} sublabel="High-momentum GitHub OSS" icon={<Code2 className="w-4 h-4" />} tone="emerald" />
        <StatCard label="Emerging Tech Signals" value={formatNumber(stats?.emergingTechnologies)} sublabel="Multi-source trend clusters" icon={<Radar className="w-4 h-4" />} tone="amber" />
        <StatCard label="High / Critical Alerts" value={formatNumber(stats?.importantAlerts)} sublabel="Security CVEs & advisories" icon={<ShieldAlert className="w-4 h-4" />} tone="rose" />
      </section>

      {/* Daily Briefing + Category Distribution Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="p-5 sm:p-6 xl:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-blue-400">
                Daily Intelligence Briefing
              </p>
              <h2 className="text-lg font-semibold tw-text-primary mt-0.5">
                {data?.briefing?.title || "Daily Technology Briefing"}
              </h2>
            </div>
            <Badge tone="neutral">
              {data?.briefing?.generationMethod === "AI" ? "AI Synthesized" : "Source-Grounded Digest"}
            </Badge>
          </div>
          <p className="text-sm tw-text-secondary">
            {data?.briefing?.executiveSummary ||
              "Run live source ingestion (`npm run ingest` or Admin Console) to populate today's intelligence briefing."}
          </p>

          {data?.briefing?.sections && data.briefing.sections.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {data.briefing.sections.slice(0, 4).map((sec) => (
                <div key={sec.title} className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider tw-text-secondary">
                    {sec.title}
                  </h3>
                  <ul className="space-y-2">
                    {sec.items.slice(0, 3).map((it, idx) => (
                      <li key={idx} className="text-xs">
                        {it.url ? (
                          <a
                            href={it.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tw-text-primary hover:text-blue-400 font-medium line-clamp-2 inline-flex items-start gap-1 transition"
                          >
                            <span>{it.label}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-60" />
                          </a>
                        ) : (
                          <span className="tw-text-primary font-medium line-clamp-2">{it.label}</span>
                        )}
                        <div className="text-[11px] tw-text-muted mt-0.5">{it.meta}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Database className="w-5 h-5" />}
              title="Awaiting first live collection"
              description="TECH WATCH never inserts fake news. Trigger ingestion to collect live developments from official RSS feeds, GitHub, arXiv, OpenRouter, and security advisories."
            />
          )}
        </Card>

        {/* Category Distribution Chart */}
        <Card className="p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-400">
                Signal Coverage
              </p>
              <h2 className="text-lg font-semibold tw-text-primary mt-0.5">
                By Category
              </h2>
            </div>
            <Link href="/news" className="text-xs text-blue-400 hover:underline inline-flex items-center gap-0.5">
              All <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          {chartData.length > 0 ? (
            <div className="h-64 w-full mt-auto">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ left: 6, right: 16, top: 4, bottom: 4 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e1627",
                      border: "1px solid rgba(148,163,184,0.2)",
                      borderRadius: 10,
                      color: "#f1f5f9",
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs tw-text-muted text-center p-6">
              Category distribution renders automatically after the first data collection.
            </div>
          )}
        </Card>
      </section>

      {/* Live Intelligence Feed + Right Rail */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Feed */}
        <div className="xl:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold tw-text-primary flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" /> Latest Verified Developments
            </h2>
            <Link href="/news" className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1">
              Open News Centre <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data?.latestArticles && data.latestArticles.length > 0 ? (
            <div className="space-y-3">
              {data.latestArticles.map((art) => (
                <Card key={art.id} hover className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {art.category && <Badge tone="blue">{art.category.name}</Badge>}
                    <Badge tone={importanceTone(art.importance)}>{art.importance}</Badge>
                    {art.company && (
                      <Link href={`/companies/${art.company.slug}`}>
                        <Badge tone="cyan">{art.company.name}</Badge>
                      </Link>
                    )}
                    <Badge tone={art.aiStatus === "ANALYZED" ? "emerald" : "neutral"}>
                      {art.aiStatus === "ANALYZED" ? "AI Analyzed" : art.aiStatus === "DETERMINISTIC" ? "Extracted" : "Source Original"}
                    </Badge>
                    <span className="ml-auto tw-text-muted font-mono">
                      {formatRelativeTime(art.publishedAt)}
                    </span>
                  </div>
                  <a
                    href={art.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-base font-semibold tw-text-primary hover:text-blue-400 transition leading-snug"
                  >
                    {art.title}
                  </a>
                  <p className="text-sm tw-text-secondary line-clamp-2">{art.summary}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] tw-text-muted">
                    <span>
                      Source: <strong className="tw-text-secondary">{art.sourceName}</strong> · Collected {formatRelativeTime(art.collectedAt)}
                    </span>
                    <a
                      href={art.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-400 hover:underline font-medium"
                    >
                      Original source <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Activity className="w-5 h-5" />}
              title="No developments collected yet"
              description="Run live source collection to fetch the latest technology announcements, AI news, and research papers."
            />
          )}
        </div>

        {/* Right rail: Trending AI Models, Repos, Trends, Risks */}
        <div className="space-y-5">
          {/* Emerging Trends */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold tw-text-primary flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-violet-400" /> Emerging Tech Signals
              </h3>
              <Link href="/future-radar" className="text-[11px] text-blue-400 hover:underline">
                Radar →
              </Link>
            </div>
            {data?.trending.trends && data.trending.trends.length > 0 ? (
              <div className="space-y-2.5">
                {data.trending.trends.map((t) => (
                  <div key={t.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium tw-text-primary truncate">{t.name}</span>
                      <span className="font-mono text-violet-400 font-semibold">{Math.round(t.trendScore)}/100</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-500/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-400"
                        style={{ width: `${Math.min(100, t.trendScore)}%` }}
                      />
                    </div>
                    <div className="text-[10px] tw-text-muted">
                      {t.signalCount} signals · {t.confidence} confidence
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs tw-text-muted">Signals compute automatically once sources are ingested.</p>
            )}
          </Card>

          {/* Latest AI Models */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold tw-text-primary flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-blue-400" /> Latest AI Models
              </h3>
              <Link href="/ai-centre" className="text-[11px] text-blue-400 hover:underline">
                Centre →
              </Link>
            </div>
            {data?.trending.models && data.trending.models.length > 0 ? (
              <ul className="space-y-2.5">
                {data.trending.models.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-2 text-xs pb-2 border-b border-[var(--border-subtle)] last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="font-medium tw-text-primary truncate">{m.name}</div>
                      <div className="text-[11px] tw-text-muted">
                        {m.provider} · {formatContextWindow(m.contextWindow)} ctx
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge tone={m.hasFreeTier ? "emerald" : "neutral"}>
                        {m.hasFreeTier ? "Free" : formatPricePerMillion(m.inputPricePerM)}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs tw-text-muted">Models populate from OpenRouter&apos;s public catalog.</p>
            )}
          </Card>

          {/* Trending Repos */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold tw-text-primary flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-emerald-400" /> Open-Source Momentum
              </h3>
              <Link href="/developers" className="text-[11px] text-blue-400 hover:underline">
                Hub →
              </Link>
            </div>
            {data?.trending.repositories && data.trending.repositories.length > 0 ? (
              <ul className="space-y-2.5">
                {data.trending.repositories.map((r) => (
                  <li key={r.id} className="pb-2 border-b border-[var(--border-subtle)] last:border-0 last:pb-0">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 text-xs font-medium tw-text-primary hover:text-emerald-400"
                    >
                      <span className="truncate">{r.fullName}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-amber-400 shrink-0">
                        <Star className="w-3 h-3" /> {formatNumber(r.stars)}
                      </span>
                    </a>
                    {r.description && (
                      <p className="text-[11px] tw-text-muted line-clamp-1 mt-0.5">{r.description}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs tw-text-muted">GitHub repositories populate after ingestion.</p>
            )}
          </Card>

          {/* Recent Changes */}
          {data?.recentChanges && data.recentChanges.length > 0 && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold tw-text-primary flex items-center gap-1.5">
                  <GitCompare className="w-4 h-4 text-cyan-400" /> Recent Changes
                </h3>
                <Link href="/evolution" className="text-[11px] text-blue-400 hover:underline">
                  All →
                </Link>
              </div>
              <ul className="space-y-2 text-xs">
                {data.recentChanges.map((ch) => (
                  <li key={ch.id} className="pb-2 border-b border-[var(--border-subtle)] last:border-0 last:pb-0">
                    <div className="font-medium tw-text-primary">{ch.entityName}</div>
                    <div className="text-[11px] tw-text-muted font-mono">
                      {ch.field}: {ch.previousValue ?? "—"} → <span className="text-cyan-400">{ch.newValue ?? "—"}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </section>
    </div>
  );
}

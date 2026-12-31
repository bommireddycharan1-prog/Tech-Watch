"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Radar,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Newspaper,
} from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import { formatRelativeTime } from "@/lib/utils";

interface HeroSlideProps {
  aiStatus?: { configured: boolean; activeProvider: string; model: string | null };
  totalArticles: number;
  activeSources: number;
  totalModels: number;
  importantAlerts: number;
  latestArticle?: {
    title: string;
    sourceName: string;
    publishedAt: string;
    canonicalUrl: string;
    category?: { name: string } | null;
    company?: { name: string } | null;
  };
  topTrend?: {
    name: string;
    trendScore: number;
    confidence: string;
    signalCount: number;
  };
  latestRisk?: {
    title: string;
    severity: string;
    sourceName: string;
  };
  isAdmin: boolean;
  ingesting: boolean;
  onIngest: () => void;
}

export function HeroSpotlightSlider({
  aiStatus,
  totalArticles,
  activeSources,
  totalModels,
  importantAlerts,
  latestArticle,
  topTrend,
  latestRisk,
  isAdmin,
  ingesting,
  onIngest,
}: HeroSlideProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slideCount = 4;

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => {
      setIndex((i) => (i + 1) % slideCount);
    }, 6500);
    return () => clearInterval(t);
  }, [paused]);

  const prev = () => setIndex((i) => (i - 1 + slideCount) % slideCount);
  const next = () => setIndex((i) => (i + 1) % slideCount);

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-lg"
    >
      {/* Subtle architectural grid & restrained directional glow */}
      <div className="absolute inset-0 tw-grid-bg pointer-events-none" />
      <div
        className="absolute inset-0 pointer-events-none transition-all duration-700"
        style={{
          background:
            index === 0
              ? "radial-gradient(ellipse 65% 80% at 88% 20%, rgba(37,99,235,0.16), transparent 65%)"
              : index === 1
                ? "radial-gradient(ellipse 65% 80% at 88% 20%, rgba(14,165,233,0.16), transparent 65%)"
                : index === 2
                  ? "radial-gradient(ellipse 65% 80% at 88% 20%, rgba(16,185,129,0.15), transparent 65%)"
                  : "radial-gradient(ellipse 65% 80% at 88% 20%, rgba(225,29,72,0.14), transparent 65%)",
        }}
      />

      {/* Decorative subtle signal rings (right side, desktop) */}
      <svg
        aria-hidden="true"
        className="hidden lg:block absolute -right-12 -top-12 w-80 h-80 opacity-20 pointer-events-none"
        viewBox="0 0 200 200"
        fill="none"
      >
        <circle cx="100" cy="100" r="90" stroke="currentColor" strokeWidth="0.5" className="text-blue-400" />
        <circle cx="100" cy="100" r="65" stroke="currentColor" strokeWidth="0.6" strokeDasharray="4 4" className="text-cyan-400" />
        <circle cx="100" cy="100" r="40" stroke="currentColor" strokeWidth="0.7" className="text-emerald-400" />
        <line x1="10" y1="100" x2="190" y2="100" stroke="currentColor" strokeWidth="0.4" className="text-slate-400" />
        <line x1="100" y1="10" x2="100" y2="190" stroke="currentColor" strokeWidth="0.4" className="text-slate-400" />
      </svg>

      <div className="relative z-10 p-6 sm:p-8 min-h-[215px] flex flex-col justify-between gap-6">
        {/* Slide Content */}
        <div key={index} className="tw-slide-in flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {index === 0 && (
            <>
              <div className="space-y-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="cyan">
                    <span className="relative flex h-2 w-2 mr-0.5">
                      <span className="tw-ping-ring absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400" />
                    </span>
                    Global Technology Intelligence
                  </Badge>
                  <Badge tone={aiStatus?.configured ? "emerald" : "amber"}>
                    {aiStatus?.configured
                      ? `AI: ${aiStatus.activeProvider.toUpperCase()} (${aiStatus.model})`
                      : "AI Provider: Inactive (Add key in Settings)"}
                  </Badge>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight tw-text-primary leading-tight">
                  Monitor the Present. Understand the Changes.{" "}
                  <span className="text-blue-400">Discover the Future.</span>
                </h1>
                <p className="text-sm tw-text-secondary max-w-xl">
                  Tracking <strong className="tw-text-primary tw-tabular">{totalArticles}</strong> live developments across{" "}
                  <strong className="tw-text-primary tw-tabular">{activeSources}</strong> verified sources and{" "}
                  <strong className="tw-text-primary tw-tabular">{totalModels}</strong> AI models — auto-refreshed every 5 minutes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link href="/research">
                  <Button size="lg">
                    <Sparkles className="w-4 h-4" /> Ask Research Engine
                  </Button>
                </Link>
                {isAdmin && (
                  <Button variant="secondary" size="lg" onClick={onIngest} disabled={ingesting}>
                    <RefreshCw className={`w-4 h-4 ${ingesting ? "animate-spin" : ""}`} />
                    {ingesting ? "Collecting…" : "Run Live Ingestion"}
                  </Button>
                )}
              </div>
            </>
          )}

          {index === 1 && (
            <>
              <div className="space-y-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">
                    <Newspaper className="w-3 h-3" /> Latest Breaking Story
                  </Badge>
                  {latestArticle?.company && <Badge tone="cyan">{latestArticle.company.name}</Badge>}
                  {latestArticle && (
                    <span className="text-xs font-mono tw-text-muted">
                      {formatRelativeTime(latestArticle.publishedAt)}
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight tw-text-primary leading-snug line-clamp-2">
                  {latestArticle?.title || "Waiting for the next live intelligence drop…"}
                </h2>
                <p className="text-sm tw-text-secondary">
                  Source: <strong className="tw-text-primary">{latestArticle?.sourceName || "Official feeds"}</strong>
                  {latestArticle?.category ? ` · ${latestArticle.category.name}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link href="/news">
                  <Button size="lg">
                    Open News &amp; Analyze <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </>
          )}

          {index === 2 && (
            <>
              <div className="space-y-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="emerald">
                    <Radar className="w-3 h-3" /> Emerging Tech Signal
                  </Badge>
                  {topTrend && (
                    <Badge tone="neutral">{topTrend.confidence} confidence</Badge>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight tw-text-primary leading-snug">
                  {topTrend ? topTrend.name : "Monitoring Emerging AI & Developer Signals"}
                </h2>
                <p className="text-sm tw-text-secondary">
                  {topTrend
                    ? `Trend score ${Math.round(topTrend.trendScore)}/100 across ${topTrend.signalCount} independent signals.`
                    : `Comparing ${totalModels} AI models with live catalog & pricing tracking.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link href="/future-radar">
                  <Button size="lg">
                    Explore Future Radar <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/ai-centre">
                  <Button variant="secondary" size="lg">AI Models</Button>
                </Link>
              </div>
            </>
          )}

          {index === 3 && (
            <>
              <div className="space-y-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="rose">
                    <ShieldAlert className="w-3 h-3" /> Security &amp; Risk Pulse
                  </Badge>
                  <Badge tone="amber">
                    <span className="tw-tabular">{importantAlerts}</span> active high/critical alerts
                  </Badge>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight tw-text-primary leading-snug line-clamp-2">
                  {latestRisk?.title || "Monitoring CVEs, outages, pricing & API deprecations"}
                </h2>
                <p className="text-sm tw-text-secondary">
                  {latestRisk
                    ? `${latestRisk.severity} severity · ${latestRisk.sourceName}`
                    : "Real-time advisories from official security and developer feeds."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link href="/risk-radar">
                  <Button size="lg">
                    Open Risk Radar <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </>
          )}
        </div>

        {/* Clean Slide Controls & Progress Indicators */}
        <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border-subtle)]/70">
          <div className="flex items-center gap-2" role="tablist" aria-label="Dashboard spotlight slides">
            {["Overview", "Breaking", "Signals", "Risks"].map((label, i) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={index === i}
                onClick={() => setIndex(i)}
                className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                  index === i
                    ? "bg-blue-500/15 text-blue-400 border border-blue-500/35"
                    : "tw-text-muted hover:tw-text-primary border border-transparent"
                }`}
              >
                <span
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    index === i ? "w-4 bg-blue-400" : "w-1.5 bg-slate-500/50 group-hover:bg-slate-400"
                  }`}
                />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={prev}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] tw-text-secondary hover:tw-text-primary transition cursor-pointer"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={next}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] tw-text-secondary hover:tw-text-primary transition cursor-pointer"
              aria-label="Next slide"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Code2, ExternalLink, GitFork, Search, ShieldAlert, Star, TrendingUp } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatNumber, formatRelativeTime } from "@/lib/utils";

interface RepoItem {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  license: string | null;
  topics: string[];
  url: string;
  isTrending: boolean;
  growthScore: number;
  repoUpdatedAt: string;
}

export default function DevelopersPage() {
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [languages, setLanguages] = useState<Array<{ language: string; count: number }>>([]);
  const [advisories, setAdvisories] = useState<Array<{ id: string; title: string; severity: string; advisoryUrl: string | null; sourceName: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [language, setLanguage] = useState("");
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [sort, setSort] = useState("stars");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (language) params.set("language", language);
      if (trendingOnly) params.set("trending", "true");
      params.set("sort", sort);
      const res = await fetch(`/api/repositories?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRepos(data.items || []);
        setLanguages(data.facets?.languages || []);
        setAdvisories(data.developerAdvisories || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, language, trendingOnly, sort]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Developer Intelligence Hub"
        title="Open-Source & Ecosystem Monitor"
        description="Live repositories, velocity metrics, licenses, and security advisories collected from the official GitHub REST API."
      />

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search repositories, topics, descriptions…"
            className="pl-9"
          />
        </div>
        <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="">All Languages</option>
          {languages.map((l) => (
            <option key={l.language} value={l.language}>
              {l.language} ({l.count})
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="stars">Most Stars</option>
          <option value="growth">Fastest Growth (Stars/Day)</option>
          <option value="forks">Most Forks</option>
          <option value="updated">Recently Updated</option>
        </Select>
        <Button
          variant={trendingOnly ? "primary" : "secondary"}
          size="sm"
          onClick={() => setTrendingOnly((v) => !v)}
        >
          <TrendingUp className="w-3.5 h-3.5" /> Trending Only
        </Button>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-3">
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28" />)
          ) : repos.length === 0 ? (
            <EmptyState
              icon={<Code2 className="w-6 h-6" />}
              title="No repositories collected yet"
              description="Run live ingestion to query the official GitHub public API for trending AI and developer repositories."
            />
          ) : (
            repos.map((r) => (
              <Card key={r.id} hover className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base font-semibold tw-text-primary hover:text-emerald-400 transition inline-flex items-center gap-1.5"
                    >
                      {r.fullName}
                      <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                    </a>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {r.language && <Badge tone="cyan">{r.language}</Badge>}
                      {r.isTrending && <Badge tone="emerald">Trending · {r.growthScore}/day</Badge>}
                      {r.license && <Badge tone="neutral">{r.license}</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="inline-flex items-center gap-1 text-amber-400">
                      <Star className="w-3.5 h-3.5" /> {formatNumber(r.stars)}
                    </span>
                    <span className="inline-flex items-center gap-1 tw-text-secondary">
                      <GitFork className="w-3.5 h-3.5" /> {formatNumber(r.forks)}
                    </span>
                  </div>
                </div>
                {r.description && <p className="text-sm tw-text-secondary">{r.description}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tw-text-muted">
                  <div className="flex flex-wrap gap-1.5">
                    {r.topics.slice(0, 5).map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded bg-slate-500/10 font-mono">
                        #{t}
                      </span>
                    ))}
                  </div>
                  <span className="font-mono">Updated {formatRelativeTime(r.repoUpdatedAt)}</span>
                </div>
              </Card>
            ))
          )}
        </div>

        {/* Security Advisories sidebar */}
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400" /> Developer Security Advisories
            </h2>
            {advisories.length === 0 ? (
              <p className="text-xs tw-text-muted">No advisories collected yet.</p>
            ) : (
              <ul className="space-y-3">
                {advisories.map((adv) => (
                  <li key={adv.id} className="text-xs pb-3 border-b border-[var(--border-subtle)] last:border-0 last:pb-0 space-y-1">
                    <Badge tone={adv.severity === "CRITICAL" ? "rose" : adv.severity === "HIGH" ? "amber" : "neutral"}>
                      {adv.severity}
                    </Badge>
                    {adv.advisoryUrl ? (
                      <a
                        href={adv.advisoryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block font-medium tw-text-primary hover:text-rose-400"
                      >
                        {adv.title}
                      </a>
                    ) : (
                      <p className="font-medium tw-text-primary">{adv.title}</p>
                    )}
                    <p className="text-[11px] tw-text-muted">{adv.sourceName}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

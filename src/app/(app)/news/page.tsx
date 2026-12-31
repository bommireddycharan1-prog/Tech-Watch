"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bookmark,
  ExternalLink,
  Newspaper,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface ArticleItem {
  id: string;
  title: string;
  summary: string;
  content: string | null;
  sourceName: string;
  canonicalUrl: string;
  publishedAt: string;
  collectedAt: string;
  importance: string;
  aiStatus: string;
  tags: string[];
  entities: string[];
  category: { slug: string; name: string; color: string | null } | null;
  company: { slug: string; name: string } | null;
  latestAnalysis: {
    method: string;
    provider: string;
    model: string | null;
    summary: string;
    keyPoints: string[];
    whatChanged: string | null;
    whyItMatters: string | null;
    whoIsAffected: string | null;
    whatsNext: string | null;
    glossary: Array<{ term: string; explanation: string }>;
    confidenceNote: string | null;
  } | null;
}

export default function NewsPage() {
  const { user, toast } = useApp();
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [categories, setCategories] = useState<Array<{ slug: string; name: string; count: number }>>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [importance, setImportance] = useState("");
  const [source, setSource] = useState("");
  const [sort, setSort] = useState("date");

  const [activeArticle, setActiveArticle] = useState<ArticleItem | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (category) params.set("category", category);
      if (importance) params.set("importance", importance);
      if (source) params.set("source", source);
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", "18");

      const res = await fetch(`/api/articles?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setArticles(data.items || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        setCategories(data.facets?.categories || []);
        setSources(data.facets?.sources || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, category, importance, source, sort, page]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const openArticle = (art: ArticleItem) => {
    setActiveArticle(art);
    fetch(`/api/articles/${art.id}/read`, { method: "POST" }).catch(() => {});
  };

  const handleBookmark = async (art: ArticleItem) => {
    if (!user) {
      toast({ type: "info", title: "Sign in required", message: "Please sign in to save bookmarks." });
      return;
    }
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType: "ARTICLE",
        entityId: art.id,
        title: art.title,
        url: art.canonicalUrl,
        sourceName: art.sourceName,
      }),
    });
    if (res.ok) toast({ type: "success", title: "Saved to bookmarks" });
    else toast({ type: "error", title: "Could not save bookmark" });
  };

  const handleAnalyze = async (art: ArticleItem) => {
    setAnalyzing(true);
    try {
      const res = await fetch(`/api/articles/${art.id}/analyze`, { method: "POST" });
      if (!res.ok) {
        toast({ type: "error", title: "Analysis failed" });
        return;
      }
      const analysis = await res.json();
      setActiveArticle({
        ...art,
        aiStatus: analysis.method === "AI" ? "ANALYZED" : "DETERMINISTIC",
        latestAnalysis: analysis,
      });
      toast({
        type: "success",
        title: analysis.method === "AI" ? "AI Analysis Complete" : "Source Extract Ready",
        message:
          analysis.method === "AI"
            ? `Analyzed by ${analysis.provider} (${analysis.model || "default"})`
            : "AI provider unavailable; extracted directly from source text.",
      });
      load();
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Global Technology News Centre"
        title="Verified News & Developments"
        description="Deduplicated feed across 13 global technology categories with transparent publisher attribution and on-demand intelligence analysis."
      />

      {/* Category Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => { setCategory(""); setPage(1); }}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
            category === ""
              ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
              : "tw-text-secondary border-[var(--border-subtle)] hover:tw-text-primary"
          }`}
        >
          All ({total})
        </button>
        {categories.map((c) => (
          <button
            key={c.slug}
            onClick={() => { setCategory(c.slug); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
              category === c.slug
                ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                : "tw-text-secondary border-[var(--border-subtle)] hover:tw-text-primary"
            }`}
          >
            {c.name} ({c.count})
          </button>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            placeholder="Filter headlines, summaries, sources…"
            className="pl-9"
          />
        </div>
        <Select value={importance} onChange={(e) => { setImportance(e.target.value); setPage(1); }}>
          <option value="">All Importance</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>
        <Select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
          <option value="">All Sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="date">Newest First</option>
          <option value="importance">Highest Importance</option>
        </Select>
      </Card>

      {/* Articles */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32" />)}
        </div>
      ) : articles.length === 0 ? (
        <EmptyState
          icon={<Newspaper className="w-6 h-6" />}
          title="No articles found"
          description="Try broadening your search filters or run live ingestion to pull recent stories from official technology feeds."
        />
      ) : (
        <div className="space-y-3">
          {articles.map((art) => (
            <Card key={art.id} hover className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {art.category && <Badge tone="blue">{art.category.name}</Badge>}
                <Badge tone={art.importance === "CRITICAL" ? "rose" : art.importance === "HIGH" ? "amber" : "neutral"}>
                  {art.importance}
                </Badge>
                {art.company && <Badge tone="cyan">{art.company.name}</Badge>}
                <span className="ml-auto tw-text-muted font-mono">
                  {formatRelativeTime(art.publishedAt)}
                </span>
              </div>

              <button
                onClick={() => openArticle(art)}
                className="text-left block text-base font-semibold tw-text-primary hover:text-blue-400 transition cursor-pointer"
              >
                {art.title}
              </button>

              <p className="text-sm tw-text-secondary line-clamp-2">{art.summary}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] tw-text-muted">
                  <strong className="tw-text-secondary">{art.sourceName}</strong> · Published {formatDate(art.publishedAt)}
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => openArticle(art)}>
                    <Sparkles className="w-3.5 h-3.5" /> Analyze
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleBookmark(art)}>
                    <Bookmark className="w-3.5 h-3.5" /> Save
                  </Button>
                  <a
                    href={art.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline px-2 py-1"
                  >
                    Source <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-xs font-mono tw-text-secondary">
            Page {page} of {totalPages}
          </span>
          <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      {/* Article Intelligence Modal */}
      <Modal
        open={Boolean(activeArticle)}
        onClose={() => setActiveArticle(null)}
        title="Intelligence Brief & Source View"
        size="lg"
      >
        {activeArticle && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {activeArticle.category && <Badge tone="blue">{activeArticle.category.name}</Badge>}
              <Badge tone="neutral">{activeArticle.sourceName}</Badge>
              <Badge tone="neutral">{formatDate(activeArticle.publishedAt)}</Badge>
            </div>
            <h3 className="text-lg font-bold tw-text-primary leading-snug">{activeArticle.title}</h3>
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider tw-text-muted">
                Original Publisher Statement
              </p>
              <p className="text-sm tw-text-secondary">{activeArticle.summary}</p>
              <a
                href={activeArticle.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:underline pt-1"
              >
                Read original article <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {activeArticle.latestAnalysis ? (
              <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={activeArticle.latestAnalysis.method === "AI" ? "emerald" : "amber"}>
                    {activeArticle.latestAnalysis.method === "AI"
                      ? `AI Analysis · ${activeArticle.latestAnalysis.provider}`
                      : "Source Extract (AI Fallback)"}
                  </Badge>
                  <Button variant="ghost" size="sm" onClick={() => handleAnalyze(activeArticle)} disabled={analyzing}>
                    {analyzing ? "Re-running…" : "Refresh"}
                  </Button>
                </div>
                {activeArticle.latestAnalysis.keyPoints.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold tw-text-primary mb-1">Key Points</p>
                    <ul className="list-disc pl-5 space-y-1 text-xs tw-text-secondary">
                      {activeArticle.latestAnalysis.keyPoints.map((pt, idx) => <li key={idx}>{pt}</li>)}
                    </ul>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="font-semibold tw-text-primary">Why It Matters</p>
                    <p className="tw-text-secondary mt-0.5">{activeArticle.latestAnalysis.whyItMatters}</p>
                  </div>
                  <div>
                    <p className="font-semibold tw-text-primary">Who Is Affected</p>
                    <p className="tw-text-secondary mt-0.5">{activeArticle.latestAnalysis.whoIsAffected}</p>
                  </div>
                </div>
                {activeArticle.latestAnalysis.glossary?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold tw-text-primary mb-1">Key Terms</p>
                    <div className="space-y-1 text-xs tw-text-secondary">
                      {activeArticle.latestAnalysis.glossary.map((g, i) => (
                        <div key={i}><strong className="tw-text-primary">{g.term}:</strong> {g.explanation}</div>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[11px] tw-text-muted italic">{activeArticle.latestAnalysis.confidenceNote}</p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-4">
                <div className="text-xs tw-text-secondary">
                  Generate an evidence-grounded breakdown separating publisher claims from analytical notes.
                </div>
                <Button onClick={() => handleAnalyze(activeArticle)} disabled={analyzing} className="whitespace-nowrap shrink-0">
                  <Sparkles className="w-4 h-4" />
                  {analyzing ? "Analyzing…" : "Run Analysis"}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

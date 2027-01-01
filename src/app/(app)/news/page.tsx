"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Download,
  ExternalLink,
  Newspaper,
  Search,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import { exportToCsv } from "@/lib/export-csv";
import { useApp } from "@/components/providers/AppProviders";

interface AnalysisData {
  method: string;
  provider: string;
  model: string | null;
  summary: string;
  keyPoints: string[];
  whatChanged: string | null;
  whyItMatters: string | null;
  whoIsAffected: string | null;
  whatsNext: string | null;
  opportunities?: string | null;
  implications?: string | null;
  glossary: Array<{ term: string; explanation: string }>;
  confidenceNote: string | null;
}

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
  latestAnalysis: AnalysisData | null;
}

function SpeakButton({
  sectionId,
  speakingId,
  onToggle,
  label,
}: {
  sectionId: string;
  speakingId: string | null;
  onToggle: (id: string) => void;
  label?: string;
}) {
  const isPlaying = speakingId === sectionId;
  return (
    <button
      type="button"
      onClick={() => onToggle(sectionId)}
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
        isPlaying
          ? "bg-cyan-500/20 text-cyan-400 border-cyan-500/40"
          : "tw-text-muted border-[var(--border-subtle)] hover:tw-text-primary hover:border-blue-500/40"
      }`}
      title={isPlaying ? "Stop listening" : `Listen${label ? ` to ${label}` : ""}`}
      aria-label={isPlaying ? "Stop listening" : `Listen${label ? ` to ${label}` : ""}`}
    >
      {isPlaying ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
      {label ? <span>{isPlaying ? "Stop" : label}</span> : null}
    </button>
  );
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
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const speechGenRef = useRef(0);

  const stopSpeaking = useCallback(() => {
    speechGenRef.current++;
    setSpeakingId(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakSection = useCallback(
    (sectionId: string, text: string) => {
      if (speakingId === sectionId) {
        stopSpeaking();
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        toast({ type: "warning", title: "Voice playback is not supported in this browser." });
        return;
      }
      const clean = text.replace(/\s+/g, " ").trim();
      if (!clean) return;

      stopSpeaking();
      const myGen = ++speechGenRef.current;
      setSpeakingId(sectionId);

      // Split into short chunks so mobile Chrome never cuts off long explanations
      const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
      const chunks: string[] = [];
      let cur = "";
      for (const s of sentences) {
        const t = s.trim();
        if (!t) continue;
        if ((cur + " " + t).trim().length <= 190) cur = (cur + " " + t).trim();
        else {
          if (cur) chunks.push(cur);
          cur = t;
        }
      }
      if (cur) chunks.push(cur);

      let idx = 0;
      const playNext = () => {
        if (myGen !== speechGenRef.current) return;
        if (idx >= chunks.length) {
          setSpeakingId(null);
          return;
        }
        const utter = new SpeechSynthesisUtterance(chunks[idx++]);
        utter.rate = 1.02;
        utter.pitch = 1.0;
        utter.onend = playNext;
        utter.onerror = playNext;
        window.speechSynthesis.speak(utter);
      };
      playNext();
    },
    [speakingId, stopSpeaking, toast]
  );

  useEffect(() => {
    return () => stopSpeaking();
  }, [stopSpeaking]);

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
    stopSpeaking();
    setActiveArticle(art);
    fetch(`/api/articles/${art.id}/read`, { method: "POST" }).catch(() => {});
  };

  const closeModal = () => {
    stopSpeaking();
    setActiveArticle(null);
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
    stopSpeaking();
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
        type: analysis.method === "AI" ? "success" : "warning",
        title: analysis.method === "AI" ? "AI Analysis Complete" : "Source Extract Ready",
        message:
          analysis.method === "AI"
            ? `Analyzed live by ${analysis.provider} (${analysis.model || "default"})`
            : analysis.confidenceNote || "AI provider unavailable; extracted directly from source text.",
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const buildFullNarration = (art: ArticleItem, a: AnalysisData) => {
    const parts = [
      `Analysis for: ${art.title}.`,
      a.summary ? `Simple Summary: ${a.summary}` : "",
      a.implications ? `Detailed Breakdown: ${a.implications}` : "",
      a.keyPoints.length > 0 ? `Key Points: ${a.keyPoints.join(". ")}` : "",
      a.whatChanged ? `What Changed: ${a.whatChanged}` : "",
      a.whyItMatters ? `Why It Matters: ${a.whyItMatters}` : "",
      a.whoIsAffected ? `Who Is Affected: ${a.whoIsAffected}` : "",
      a.whatsNext ? `What Happens Next: ${a.whatsNext}` : "",
      a.opportunities ? `Opportunities and Takeaways: ${a.opportunities}` : "",
      a.glossary?.length > 0
        ? `Technical Terms: ${a.glossary.map((g) => `${g.term}: ${g.explanation}`).join(". ")}`
        : "",
    ];
    return parts.filter(Boolean).join(" ");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Global Technology News Centre"
        title="Verified News & Developments"
        description="Deduplicated feed across 13 global technology categories with transparent publisher attribution and on-demand intelligence analysis."
        actions={
          articles.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                exportToCsv(
                  "tech-watch-news",
                  ["Title", "Category", "Company", "Source", "Importance", "Published", "URL"],
                  articles.map((a) => [
                    a.title,
                    a.category?.name || "",
                    a.company?.name || "",
                    a.sourceName,
                    a.importance,
                    a.publishedAt,
                    a.canonicalUrl,
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
          ) : undefined
        }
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
          title="No articles found locally"
          description={
            q.trim().length >= 2
              ? `No local news matched "${q.trim()}". Search the live web with TinyFish instead.`
              : "Try broadening your search filters or run live ingestion to pull recent stories from official technology feeds."
          }
          action={
            q.trim().length >= 2 ? (
              <a href={`/search?q=${encodeURIComponent(q.trim())}`}>
                <Button>
                  <Search className="w-4 h-4" /> Search Live Web (TinyFish)
                </Button>
              </a>
            ) : undefined
          }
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
        onClose={closeModal}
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
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-mono uppercase tracking-wider tw-text-muted">
                  Original Publisher Statement
                </p>
                <SpeakButton
                  sectionId="original"
                  speakingId={speakingId}
                  onToggle={(id) => speakSection(id, `${activeArticle.title}. ${activeArticle.summary}`)}
                />
              </div>
              <p className="text-sm tw-text-secondary leading-relaxed">{activeArticle.summary}</p>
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
              <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={activeArticle.latestAnalysis.method === "AI" ? "emerald" : "amber"}>
                    {activeArticle.latestAnalysis.method === "AI"
                      ? `AI Analysis · ${activeArticle.latestAnalysis.provider}${activeArticle.latestAnalysis.model ? ` (${activeArticle.latestAnalysis.model})` : ""}`
                      : "Source Extract (AI Fallback)"}
                  </Badge>
                  <div className="flex items-center gap-2">
                    <SpeakButton
                      sectionId="full"
                      speakingId={speakingId}
                      onToggle={(id) =>
                        speakSection(id, buildFullNarration(activeArticle, activeArticle.latestAnalysis!))
                      }
                      label="Listen All"
                    />
                    <Button variant="ghost" size="sm" onClick={() => handleAnalyze(activeArticle)} disabled={analyzing}>
                      {analyzing ? "Analyzing…" : "Refresh"}
                    </Button>
                  </div>
                </div>

                {/* Simple Summary */}
                {activeArticle.latestAnalysis.summary && (
                  <div className="space-y-1.5 rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold tw-text-primary">Simple Summary</p>
                      <SpeakButton
                        sectionId="summary"
                        speakingId={speakingId}
                        onToggle={(id) => speakSection(id, activeArticle.latestAnalysis!.summary)}
                      />
                    </div>
                    <p className="text-sm tw-text-secondary leading-relaxed">
                      {activeArticle.latestAnalysis.summary}
                    </p>
                  </div>
                )}

                {/* Complete Detailed Breakdown */}
                {activeArticle.latestAnalysis.implications && (
                  <div className="space-y-1.5 rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold tw-text-primary">Complete Detailed Explanation</p>
                      <SpeakButton
                        sectionId="details"
                        speakingId={speakingId}
                        onToggle={(id) =>
                          speakSection(id, activeArticle.latestAnalysis!.implications || "")
                        }
                      />
                    </div>
                    <div className="space-y-2 text-sm tw-text-secondary leading-relaxed whitespace-pre-line">
                      {activeArticle.latestAnalysis.implications}
                    </div>
                  </div>
                )}

                {/* Key Points */}
                {activeArticle.latestAnalysis.keyPoints.length > 0 && (
                  <div className="space-y-1.5 rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold tw-text-primary">Key Points</p>
                      <SpeakButton
                        sectionId="keypoints"
                        speakingId={speakingId}
                        onToggle={(id) =>
                          speakSection(id, activeArticle.latestAnalysis!.keyPoints.join(". "))
                        }
                      />
                    </div>
                    <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm tw-text-secondary leading-relaxed">
                      {activeArticle.latestAnalysis.keyPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* What Changed / Why It Matters / Who Is Affected / What's Next */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                  {activeArticle.latestAnalysis.whatChanged && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold tw-text-primary">What Changed</p>
                        <SpeakButton
                          sectionId="changed"
                          speakingId={speakingId}
                          onToggle={(id) =>
                            speakSection(id, activeArticle.latestAnalysis!.whatChanged || "")
                          }
                        />
                      </div>
                      <p className="tw-text-secondary leading-relaxed">{activeArticle.latestAnalysis.whatChanged}</p>
                    </div>
                  )}
                  {activeArticle.latestAnalysis.whyItMatters && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold tw-text-primary">Why It Matters</p>
                        <SpeakButton
                          sectionId="matters"
                          speakingId={speakingId}
                          onToggle={(id) =>
                            speakSection(id, activeArticle.latestAnalysis!.whyItMatters || "")
                          }
                        />
                      </div>
                      <p className="tw-text-secondary leading-relaxed">{activeArticle.latestAnalysis.whyItMatters}</p>
                    </div>
                  )}
                  {activeArticle.latestAnalysis.whoIsAffected && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold tw-text-primary">Who Is Affected</p>
                        <SpeakButton
                          sectionId="affected"
                          speakingId={speakingId}
                          onToggle={(id) =>
                            speakSection(id, activeArticle.latestAnalysis!.whoIsAffected || "")
                          }
                        />
                      </div>
                      <p className="tw-text-secondary leading-relaxed">{activeArticle.latestAnalysis.whoIsAffected}</p>
                    </div>
                  )}
                  {activeArticle.latestAnalysis.whatsNext && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold tw-text-primary">What Happens Next</p>
                        <SpeakButton
                          sectionId="next"
                          speakingId={speakingId}
                          onToggle={(id) =>
                            speakSection(id, activeArticle.latestAnalysis!.whatsNext || "")
                          }
                        />
                      </div>
                      <p className="tw-text-secondary leading-relaxed">{activeArticle.latestAnalysis.whatsNext}</p>
                    </div>
                  )}
                </div>

                {/* Opportunities */}
                {activeArticle.latestAnalysis.opportunities && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold tw-text-primary">Opportunities & Practical Takeaways</p>
                      <SpeakButton
                        sectionId="opportunities"
                        speakingId={speakingId}
                        onToggle={(id) =>
                          speakSection(id, activeArticle.latestAnalysis!.opportunities || "")
                        }
                      />
                    </div>
                    <p className="text-xs sm:text-sm tw-text-secondary leading-relaxed">
                      {activeArticle.latestAnalysis.opportunities}
                    </p>
                  </div>
                )}

                {/* Glossary */}
                {activeArticle.latestAnalysis.glossary?.length > 0 && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold tw-text-primary">Technical Terms Explained Simply</p>
                      <SpeakButton
                        sectionId="glossary"
                        speakingId={speakingId}
                        onToggle={(id) =>
                          speakSection(
                            id,
                            activeArticle.latestAnalysis!.glossary
                              .map((g) => `${g.term}: ${g.explanation}`)
                              .join(". ")
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1.5 text-xs sm:text-sm tw-text-secondary">
                      {activeArticle.latestAnalysis.glossary.map((g, i) => (
                        <div key={i}>
                          <strong className="tw-text-primary">{g.term}:</strong> {g.explanation}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-[11px] tw-text-muted italic">{activeArticle.latestAnalysis.confidenceNote}</p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-4">
                <div className="text-xs tw-text-secondary">
                  Generate a complete, simple, step-by-step explanation of the entire article with voice playback for every section.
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

"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Globe, Search, Sparkles, Square, Volume2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

interface SearchResults {
  articles?: Array<{ id: string; title: string; sourceName: string; canonicalUrl: string }>;
  models?: Array<{ id: string; name: string; provider: string; category: string; docsUrl: string | null }>;
  companies?: Array<{ slug: string; name: string; category: string }>;
  products?: Array<{ id: string; name: string; companyName: string; officialUrl: string }>;
  repositories?: Array<{ id: string; fullName: string; language: string | null; stars: number; url: string }>;
  papers?: Array<{ id: string; title: string; primaryCat: string | null; url: string }>;
  risks?: Array<{ id: string; title: string; severity: string; advisoryUrl: string | null }>;
}

interface LiveResultItem {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface LiveAnalysis {
  method: string;
  provider: string;
  model: string | null;
  summary: string;
  implications?: string;
  keyPoints: string[];
  whatChanged: string;
  whyItMatters: string;
  whoIsAffected: string;
  whatsNext: string;
  opportunities: string;
  glossary: Array<{ term: string; explanation: string }>;
  confidenceNote: string;
}

function SpeakBtn({
  id,
  activeId,
  onToggle,
  label,
}: {
  id: string;
  activeId: string | null;
  onToggle: (id: string) => void;
  label?: string;
}) {
  const playing = activeId === id;
  return (
    <button
      type="button"
      onClick={() => onToggle(id)}
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
        playing
          ? "bg-cyan-500/20 text-cyan-400 border-cyan-500/40"
          : "tw-text-muted border-[var(--border-subtle)] hover:tw-text-primary hover:border-blue-500/40"
      }`}
    >
      {playing ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
      {label ? <span>{playing ? "Stop" : label}</span> : null}
    </button>
  );
}

function SearchContent() {
  const { toast } = useApp();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [type, setType] = useState("ALL");
  const [results, setResults] = useState<SearchResults>({});
  const [total, setTotal] = useState(0);
  const [liveFallback, setLiveFallback] = useState(false);
  const [liveSearchProvider, setLiveSearchProvider] = useState<string | null>(null);
  const [liveResults, setLiveResults] = useState<LiveResultItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedLive, setSelectedLive] = useState<LiveResultItem | null>(null);
  const [analyzingLive, setAnalyzingLive] = useState(false);
  const [liveAnalysis, setLiveAnalysis] = useState<LiveAnalysis | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const speechGenRef = useRef(0);

  const stopSpeaking = useCallback(() => {
    speechGenRef.current++;
    setSpeakingId(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakText = useCallback(
    (id: string, text: string) => {
      if (speakingId === id) {
        stopSpeaking();
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const clean = text.replace(/\s+/g, " ").trim();
      if (!clean) return;
      stopSpeaking();
      const myGen = ++speechGenRef.current;
      setSpeakingId(id);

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
        utter.rate = 1.03;
        utter.onend = playNext;
        utter.onerror = playNext;
        window.speechSynthesis.speak(utter);
      };
      playNext();
    },
    [speakingId, stopSpeaking]
  );

  useEffect(() => () => stopSpeaking(), [stopSpeaking]);

  const runSearch = useCallback(async (q: string, t: string) => {
    if (!q.trim()) {
      setResults({});
      setTotal(0);
      setLiveFallback(false);
      setLiveResults([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=${t}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setResults(data.results || {});
        setTotal(data.total || 0);
        setLiveFallback(Boolean(data.liveFallback));
        setLiveSearchProvider(data.liveSearchProvider || null);
        setLiveResults(data.liveResults || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = searchParams.get("q") || "";
    if (initial) {
      setQuery(initial);
      runSearch(initial, type);
    }
  }, [searchParams, type, runSearch]);

  const handleAnalyzeLive = async (item: LiveResultItem) => {
    stopSpeaking();
    setSelectedLive(item);
    setLiveAnalysis(null);
    setAnalyzingLive(true);
    try {
      const res = await fetch("/api/search/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!res.ok) {
        toast({ type: "error", title: "Could not analyze this result" });
        return;
      }
      const data = (await res.json()) as LiveAnalysis;
      setLiveAnalysis(data);
    } finally {
      setAnalyzingLive(false);
    }
  };

  const Section = ({
    title,
    items,
  }: {
    title: string;
    items: Array<{ key: string; label: string; meta: string; href: string; external?: boolean }>;
  }) => {
    if (items.length === 0) return null;
    return (
      <Card className="p-5 space-y-2.5">
        <h3 className="text-xs font-mono uppercase tracking-wider text-blue-400">
          {title} ({items.length})
        </h3>
        <ul className="divide-y divide-[var(--border-subtle)]">
          {items.map((it) => (
            <li key={it.key} className="py-2 flex items-center justify-between gap-3 text-sm">
              {it.external ? (
                <a href={it.href} target="_blank" rel="noopener noreferrer" className="tw-text-primary hover:text-blue-400 truncate inline-flex items-center gap-1.5 font-medium">
                  <span className="truncate">{it.label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                </a>
              ) : (
                <Link href={it.href} className="tw-text-primary hover:text-blue-400 truncate font-medium">
                  {it.label}
                </Link>
              )}
              <Badge tone="neutral">{it.meta}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Global Search & Discovery"
        title="Unified Intelligence Search"
        description="Search across news, AI models, companies, product launches, GitHub repositories, arXiv papers, and security advisories."
      />

      <Card className="p-4">
        <form onSubmit={(e) => { e.preventDefault(); runSearch(query, type); }} className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search e.g. Gemini, Claude, CVE, Kubernetes, Rust…"
              className="pl-9"
            />
          </div>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="ALL">All Types</option>
            <option value="ARTICLES">News</option>
            <option value="MODELS">AI Models</option>
            <option value="COMPANIES">Companies</option>
            <option value="PRODUCTS">Products</option>
            <option value="REPOSITORIES">Repositories</option>
            <option value="PAPERS">Papers</option>
            <option value="RISKS">Security Risks</option>
          </Select>
          <Button type="submit">Search</Button>
        </form>
      </Card>

      {loading ? (
        <Skeleton className="h-64" />
      ) : query && total === 0 && liveFallback && liveResults.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-3 text-xs sm:text-sm tw-text-primary">
            <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              <strong>No results found here</strong> for &ldquo;{query}&rdquo; — so I used{" "}
              <strong>{liveSearchProvider === "tinyfish" ? "TinyFish" : "TinyFish live web search"}</strong> to respond.
            </span>
          </div>
          <Card className="p-5 space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              Live Web Results ({liveResults.length})
            </h3>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {liveResults.map((item, idx) => (
                <li key={`${item.url}-${idx}`} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold tw-text-primary hover:text-cyan-400 inline-flex items-center gap-1.5"
                    >
                      <span>{item.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    </a>
                    <div className="flex items-center gap-2">
                      <Badge tone="cyan">{item.source}</Badge>
                      <Button variant="ghost" size="sm" onClick={() => handleAnalyzeLive(item)}>
                        <Sparkles className="w-3.5 h-3.5" /> Analyze
                      </Button>
                    </div>
                  </div>
                  {item.snippet && (
                    <p className="text-xs tw-text-secondary leading-relaxed">{item.snippet}</p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : query && total === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="No matches found"
          description={`Nothing in the collected database matched "${query}". Try a different keyword or run source ingestion.`}
        />
      ) : total > 0 ? (
        <div className="space-y-4">
          <p className="text-xs font-mono tw-text-muted">Found {total} results for &ldquo;{query}&rdquo;</p>
          <Section
            title="Companies"
            items={(results.companies || []).map((c) => ({ key: c.slug, label: c.name, meta: c.category, href: `/companies/${c.slug}` }))}
          />
          <Section
            title="AI Models"
            items={(results.models || []).map((m) => ({ key: m.id, label: m.name, meta: m.provider, href: m.docsUrl || "/ai-centre", external: Boolean(m.docsUrl) }))}
          />
          <Section
            title="News & Developments"
            items={(results.articles || []).map((a) => ({ key: a.id, label: a.title, meta: a.sourceName, href: a.canonicalUrl, external: true }))}
          />
          <Section
            title="Repositories"
            items={(results.repositories || []).map((r) => ({ key: r.id, label: r.fullName, meta: `${r.stars.toLocaleString()} ★`, href: r.url, external: true }))}
          />
          <Section
            title="Products"
            items={(results.products || []).map((p) => ({ key: p.id, label: p.name, meta: p.companyName, href: p.officialUrl, external: true }))}
          />
          <Section
            title="Research Papers"
            items={(results.papers || []).map((p) => ({ key: p.id, label: p.title, meta: p.primaryCat || "arXiv", href: p.url, external: true }))}
          />
          <Section
            title="Security Advisories"
            items={(results.risks || []).map((r) => ({ key: r.id, label: r.title, meta: r.severity, href: r.advisoryUrl || "/risk-radar", external: Boolean(r.advisoryUrl) }))}
          />
        </div>
      ) : null}

      {/* Live Web Result Analysis Modal */}
      <Modal
        open={Boolean(selectedLive)}
        onClose={() => { stopSpeaking(); setSelectedLive(null); }}
        title="TinyFish Web Analysis"
        size="lg"
      >
        {selectedLive && (
          <div className="space-y-4">
            <h3 className="text-base font-bold tw-text-primary leading-snug">{selectedLive.title}</h3>
            <a
              href={selectedLive.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:underline"
            >
              Open original source ({selectedLive.source}) <ExternalLink className="w-3 h-3" />
            </a>

            {analyzingLive ? (
              <div className="space-y-2 py-4">
                <Skeleton className="h-16" />
                <Skeleton className="h-24" />
              </div>
            ) : liveAnalysis ? (
              <div className="space-y-3 rounded-xl border border-blue-500/25 bg-blue-500/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={liveAnalysis.method === "AI" ? "emerald" : "amber"}>
                    {liveAnalysis.method === "AI"
                      ? `AI Analysis · ${liveAnalysis.provider}${liveAnalysis.model ? ` (${liveAnalysis.model})` : ""}`
                      : "Source Extract (AI Fallback)"}
                  </Badge>
                  <SpeakBtn
                    id="full"
                    activeId={speakingId}
                    onToggle={(id) =>
                      speakText(
                        id,
                        [
                          liveAnalysis.summary,
                          liveAnalysis.implications || "",
                          liveAnalysis.keyPoints.join(". "),
                          liveAnalysis.whyItMatters,
                          liveAnalysis.whatsNext,
                        ]
                          .filter(Boolean)
                          .join(" ")
                      )
                    }
                    label="Listen All"
                  />
                </div>
                {liveAnalysis.summary && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold tw-text-primary">Simple Summary</p>
                      <SpeakBtn id="summary" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.summary)} />
                    </div>
                    <p className="text-sm tw-text-secondary leading-relaxed">{liveAnalysis.summary}</p>
                  </div>
                )}
                {liveAnalysis.implications && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold tw-text-primary">Detailed Breakdown</p>
                      <SpeakBtn id="details" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.implications || "")} />
                    </div>
                    <p className="text-sm tw-text-secondary leading-relaxed whitespace-pre-line">{liveAnalysis.implications}</p>
                  </div>
                )}
                {liveAnalysis.keyPoints.length > 0 && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold tw-text-primary">Key Points</p>
                      <SpeakBtn id="kp" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.keyPoints.join(". "))} />
                    </div>
                    <ul className="list-disc pl-5 text-xs sm:text-sm tw-text-secondary space-y-1">
                      {liveAnalysis.keyPoints.map((pt, i) => <li key={i}>{pt}</li>)}
                    </ul>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {liveAnalysis.whatChanged && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold tw-text-primary">What Changed</p>
                        <SpeakBtn id="changed" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.whatChanged)} />
                      </div>
                      <p className="text-xs sm:text-sm tw-text-secondary leading-relaxed">{liveAnalysis.whatChanged}</p>
                    </div>
                  )}
                  {liveAnalysis.whyItMatters && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold tw-text-primary">Why It Matters</p>
                        <SpeakBtn id="matters" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.whyItMatters)} />
                      </div>
                      <p className="text-xs sm:text-sm tw-text-secondary leading-relaxed">{liveAnalysis.whyItMatters}</p>
                    </div>
                  )}
                  {liveAnalysis.whoIsAffected && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold tw-text-primary">Who Is Affected</p>
                        <SpeakBtn id="affected" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.whoIsAffected)} />
                      </div>
                      <p className="text-xs sm:text-sm tw-text-secondary leading-relaxed">{liveAnalysis.whoIsAffected}</p>
                    </div>
                  )}
                  {liveAnalysis.whatsNext && (
                    <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold tw-text-primary">What Happens Next</p>
                        <SpeakBtn id="next" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.whatsNext)} />
                      </div>
                      <p className="text-xs sm:text-sm tw-text-secondary leading-relaxed">{liveAnalysis.whatsNext}</p>
                    </div>
                  )}
                </div>
                {liveAnalysis.opportunities && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold tw-text-primary">Opportunities & Practical Takeaways</p>
                      <SpeakBtn id="opp" activeId={speakingId} onToggle={(id) => speakText(id, liveAnalysis.opportunities)} />
                    </div>
                    <p className="text-xs sm:text-sm tw-text-secondary leading-relaxed">{liveAnalysis.opportunities}</p>
                  </div>
                )}
                {liveAnalysis.glossary?.length > 0 && (
                  <div className="rounded-lg bg-[var(--bg-canvas)]/70 p-3 border border-[var(--border-subtle)] space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold tw-text-primary">Technical Terms Explained Simply</p>
                      <SpeakBtn
                        id="glossary"
                        activeId={speakingId}
                        onToggle={(id) =>
                          speakText(id, liveAnalysis.glossary.map((g) => `${g.term}: ${g.explanation}`).join(". "))
                        }
                      />
                    </div>
                    <div className="space-y-1 text-xs sm:text-sm tw-text-secondary">
                      {liveAnalysis.glossary.map((g, i) => (
                        <div key={i}>
                          <strong className="tw-text-primary">{g.term}:</strong> {g.explanation}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[11px] tw-text-muted italic">{liveAnalysis.confidenceNote}</p>
              </div>
            ) : null}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <SearchContent />
    </Suspense>
  );
}

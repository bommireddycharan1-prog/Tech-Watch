"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, FileText, Radar } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

interface TrendItem {
  id: string;
  name: string;
  category: string;
  description: string;
  firstDetectedAt: string;
  signalCount: number;
  sourceDiversity: number;
  trendScore: number;
  confidence: string;
  potentialImpact: string;
  evidence: Array<{ title: string; url: string; source: string; date: string }>;
  breakdown: { frequency: number; diversity: number; recency: number; growth: number };
}

interface PaperItem {
  id: string;
  title: string;
  summary: string;
  authors: string[];
  primaryCat: string | null;
  url: string;
  pdfUrl: string | null;
  publishedAt: string;
}

export default function FutureRadarPage() {
  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [papers, setPapers] = useState<PaperItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/future-radar", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setTrends(d.items || []);
        setPapers(d.recentPapers || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Future Radar"
        title="Emerging Technology Detection"
        description="Explainable signal scoring across news, arXiv papers, and GitHub activity. Scores reflect measurable frequency, source diversity, recency, and momentum — not certainty claims."
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56" />)}
        </div>
      ) : trends.length === 0 ? (
        <EmptyState
          icon={<Radar className="w-6 h-6" />}
          title="No emerging signals scored yet"
          description="Collect live intelligence sources to compute explainable multi-source trend scores."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trends.map((t) => (
            <Card key={t.id} hover className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap gap-1.5 mb-1">
                    <Badge tone="violet">{t.category}</Badge>
                    <Badge tone={t.confidence === "HIGH" ? "emerald" : t.confidence === "MEDIUM" ? "amber" : "neutral"}>
                      {t.confidence} Confidence
                    </Badge>
                    <Badge tone="cyan">{t.potentialImpact} Impact</Badge>
                  </div>
                  <h3 className="text-lg font-semibold tw-text-primary">{t.name}</h3>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-bold font-mono text-violet-400">{Math.round(t.trendScore)}</div>
                  <div className="text-[10px] tw-text-muted uppercase">/ 100</div>
                </div>
              </div>

              <p className="text-xs tw-text-secondary">{t.description}</p>

              {/* Explainable score breakdown */}
              <div className="grid grid-cols-4 gap-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-2.5 text-center text-[11px]">
                <div>
                  <div className="tw-text-muted">Freq</div>
                  <div className="font-mono font-semibold tw-text-primary">{t.breakdown.frequency ?? 0}/30</div>
                </div>
                <div>
                  <div className="tw-text-muted">Sources</div>
                  <div className="font-mono font-semibold tw-text-primary">{t.breakdown.diversity ?? 0}/25</div>
                </div>
                <div>
                  <div className="tw-text-muted">Recency</div>
                  <div className="font-mono font-semibold tw-text-primary">{t.breakdown.recency ?? 0}/25</div>
                </div>
                <div>
                  <div className="tw-text-muted">Growth</div>
                  <div className="font-mono font-semibold tw-text-primary">{t.breakdown.growth ?? 0}/20</div>
                </div>
              </div>

              {t.evidence.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider tw-text-muted">
                    Supporting Evidence ({t.sourceDiversity} source{t.sourceDiversity !== 1 ? "s" : ""})
                  </p>
                  <ul className="space-y-1">
                    {t.evidence.slice(0, 3).map((ev, i) => (
                      <li key={i} className="text-xs truncate">
                        <a href={ev.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1">
                          <span className="truncate">{ev.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        <span className="tw-text-muted ml-1.5">({ev.source})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="text-[11px] tw-text-muted font-mono">First detected: {formatDate(t.firstDetectedAt)}</div>
            </Card>
          ))}
        </div>
      )}

      {/* arXiv Research Radar */}
      <section className="space-y-3 pt-2">
        <h2 className="text-lg font-semibold tw-text-primary flex items-center gap-2">
          <FileText className="w-4 h-4 text-cyan-400" /> Latest Research Signals (arXiv)
        </h2>
        {papers.length === 0 ? (
          <Card className="p-6 text-xs tw-text-muted">arXiv papers will populate during live ingestion.</Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {papers.map((p) => (
              <Card key={p.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  {p.primaryCat && <Badge tone="cyan">{p.primaryCat}</Badge>}
                  <span className="font-mono tw-text-muted">{formatDate(p.publishedAt)}</span>
                </div>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="block text-sm font-semibold tw-text-primary hover:text-cyan-400 leading-snug">
                  {p.title}
                </a>
                <p className="text-xs tw-text-secondary line-clamp-2">{p.summary}</p>
                <div className="flex items-center justify-between text-[11px] tw-text-muted">
                  <span className="truncate max-w-[75%]">{p.authors.slice(0, 3).join(", ")}</span>
                  {p.pdfUrl && (
                    <a href={p.pdfUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline shrink-0">
                      PDF ↗
                    </a>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

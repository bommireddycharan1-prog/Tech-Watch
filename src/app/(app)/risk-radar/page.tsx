"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Search, ShieldAlert } from "lucide-react";
import { Badge, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

interface RiskItem {
  id: string;
  externalId: string;
  title: string;
  description: string;
  riskCategory: string;
  severity: string;
  cvssScore: number | null;
  affectedProducts: string[];
  advisoryUrl: string | null;
  sourceName: string;
  mitigation: string | null;
  publishedAt: string;
}

function cleanPreview(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/#{1,6}\s+/g, "")
    .replace(/[*_>~]+/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export default function RiskRadarPage() {
  const [items, setItems] = useState<RiskItem[]>([]);
  const [disclaimer, setDisclaimer] = useState("");
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [severity, setSeverity] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (severity) params.set("severity", severity);
      const res = await fetch(`/api/risk-radar?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setDisclaimer(data.disclaimer || "");
      }
    } finally {
      setLoading(false);
    }
  }, [q, severity]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const sevTone = (s: string) =>
    s === "CRITICAL" ? "rose" : s === "HIGH" ? "amber" : s === "MEDIUM" ? "cyan" : "neutral";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Technology Risk Radar"
        title="Security Advisories, CVEs & Deprecations"
        description="Official reviewed security advisories sourced from the GitHub Advisory Database and monitored feeds."
      />

      {disclaimer && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-amber-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{disclaimer}</span>
        </div>
      )}

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search CVEs, packages, descriptions…" className="pl-9" />
        </div>
        <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>
      </Card>

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="w-6 h-6" />}
          title="No advisories match your view"
          description="Run live ingestion to pull official GitHub Security Advisories."
        />
      ) : (
        <div className="space-y-3">
          {items.map((r) => (
            <Card key={r.id} hover className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={sevTone(r.severity)}>{r.severity}</Badge>
                <Badge tone="neutral">{r.riskCategory.replace(/_/g, " ")}</Badge>
                {r.cvssScore !== null && <Badge tone="rose">CVSS {r.cvssScore.toFixed(1)}</Badge>}
                <span className="ml-auto text-xs font-mono tw-text-muted">{formatDate(r.publishedAt)}</span>
              </div>
              <h3 className="text-base font-semibold tw-text-primary leading-snug">{r.title}</h3>
              <p className="text-xs tw-text-secondary line-clamp-3">{cleanPreview(r.description)}</p>
              {r.affectedProducts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {r.affectedProducts.map((p) => (
                    <span key={p} className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-500/15 tw-text-primary">
                      {p}
                    </span>
                  ))}
                </div>
              )}
              {r.mitigation && (
                <div className="text-xs rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-2.5 tw-text-secondary">
                  <strong className="tw-text-primary">Mitigation guidance:</strong> {r.mitigation}
                </div>
              )}
              <div className="flex items-center justify-between text-[11px] tw-text-muted pt-1">
                <span>Source: {r.sourceName}</span>
                {r.advisoryUrl && (
                  <a href={r.advisoryUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1 font-medium">
                    Official Advisory <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

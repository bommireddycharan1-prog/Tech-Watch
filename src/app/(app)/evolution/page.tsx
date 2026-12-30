"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, ExternalLink, GitCompare } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

interface ChangeItem {
  id: string;
  entityType: string;
  entityName: string;
  field: string;
  previousValue: string | null;
  newValue: string | null;
  changeType: string;
  impact: string;
  sourceUrl: string | null;
  verified: boolean;
  detectedAt: string;
}

export default function EvolutionPage() {
  const [items, setItems] = useState<ChangeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [changeType, setChangeType] = useState("");

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (changeType) params.set("changeType", changeType);
    fetch(`/api/evolution?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, [changeType]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Technology Evolution Tracker"
        title="WHAT CHANGED?"
        description="Automated historical diff tracking for AI model pricing, free-tier quotas, context windows, deprecations, and repository licenses."
      />

      <Card className="p-4 flex items-center gap-3">
        <Select value={changeType} onChange={(e) => setChangeType(e.target.value)}>
          <option value="">All Change Types</option>
          <option value="PRICE_CHANGE">Pricing Changes</option>
          <option value="QUOTA_CHANGE">Free-Tier / Quota Changes</option>
          <option value="FEATURE_UPDATE">Context / Feature Updates</option>
          <option value="DEPRECATION">Deprecations</option>
          <option value="RELEASE">Releases</option>
          <option value="STATUS_CHANGE">License / Status Changes</option>
        </Select>
      </Card>

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<GitCompare className="w-6 h-6" />}
          title="No historical diffs recorded yet"
          description="Baseline snapshots are created on the first ingestion. Subsequent runs automatically record every real pricing, quota, context, deprecation, or license change."
        />
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Card key={c.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={c.impact === "CRITICAL" ? "rose" : c.impact === "HIGH" ? "amber" : "blue"}>
                    {c.impact}
                  </Badge>
                  <Badge tone="neutral">{c.changeType.replace(/_/g, " ")}</Badge>
                  <Badge tone="cyan">{c.entityType.replace(/_/g, " ")}</Badge>
                </div>
                <h3 className="text-base font-semibold tw-text-primary">{c.entityName}</h3>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="tw-text-muted">{c.field}:</span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400">{c.previousValue ?? "N/A"}</span>
                  <ArrowRight className="w-3.5 h-3.5 tw-text-muted" />
                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">{c.newValue ?? "N/A"}</span>
                </div>
              </div>
              <div className="text-right text-xs space-y-1 shrink-0">
                <div className="font-mono tw-text-muted">{formatDate(c.detectedAt)}</div>
                {c.sourceUrl && (
                  <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1">
                    Source <ExternalLink className="w-3 h-3" />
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

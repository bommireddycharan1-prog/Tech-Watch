"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Brain,
  Check,
  ExternalLink,
  GitCompare,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatContextWindow, formatDate, formatPricePerMillion } from "@/lib/utils";

interface AIModelItem {
  id: string;
  name: string;
  provider: string;
  category: string;
  version: string | null;
  description: string | null;
  contextWindow: number | null;
  inputPricePerM: number | null;
  outputPricePerM: number | null;
  hasFreeTier: boolean;
  apiAvailable: boolean;
  isOpenSource: boolean;
  isDeprecated: boolean;
  license: string | null;
  modalities: string[];
  capabilities: string[];
  pricingVerified: boolean;
  docsUrl: string | null;
  sourceName: string;
  releasedAt: string | null;
}

const CATEGORIES = [
  "",
  "LLM",
  "REASONING",
  "CODING",
  "MULTIMODAL",
  "IMAGE_GEN",
  "VIDEO_GEN",
  "AUDIO",
  "EMBEDDING",
  "OPEN_SOURCE",
];

export default function AICentrePage() {
  const [models, setModels] = useState<AIModelItem[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [changes, setChanges] = useState<Array<{ id: string; entityName: string; field: string; previousValue: string | null; newValue: string | null; detectedAt: string }>>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [provider, setProvider] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [openSourceOnly, setOpenSourceOnly] = useState(false);
  const [sort, setSort] = useState("recent");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (category) params.set("category", category);
      if (provider) params.set("provider", provider);
      if (freeOnly) params.set("free", "true");
      if (openSourceOnly) params.set("openSource", "true");
      params.set("sort", sort);
      params.set("limit", "48");

      const res = await fetch(`/api/ai-models?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setModels(data.items || []);
        setTotal(data.total || 0);
        setProviders(data.facets?.providers || []);
        setChanges(data.recentChanges || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, category, provider, freeOnly, openSourceOnly, sort]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const selectedModels = models.filter((m) => selectedIds.includes(m.id));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AI Intelligence Centre"
        title="AI Models & Capabilities Tracker"
        description="Verified model catalog sourced from public API endpoints. Pricing, context windows, and modalities are shown honestly — unavailable fields are explicitly marked N/A."
        actions={
          selectedIds.length >= 2 ? (
            <Button onClick={() => setCompareOpen(true)}>
              <GitCompare className="w-4 h-4" /> Compare ({selectedIds.length})
            </Button>
          ) : (
            <Badge tone="neutral">Select 2–4 models to compare</Badge>
          )
        }
      />

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search models, providers, capabilities…"
            className="pl-9"
          />
        </div>
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          {CATEGORIES.filter(Boolean).map((c) => (
            <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
          ))}
        </Select>
        <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="">All Providers</option>
          {providers.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Newest First</option>
          <option value="context">Largest Context</option>
          <option value="price">Lowest Price</option>
          <option value="name">Name (A–Z)</option>
        </Select>
        <Button
          variant={freeOnly ? "primary" : "secondary"}
          size="sm"
          onClick={() => setFreeOnly((v) => !v)}
        >
          <Sparkles className="w-3.5 h-3.5" /> Free Tier
        </Button>
        <Button
          variant={openSourceOnly ? "primary" : "secondary"}
          size="sm"
          onClick={() => setOpenSourceOnly((v) => !v)}
        >
          Open Weights
        </Button>
      </Card>

      {/* Model Changes Ticker */}
      {changes.length > 0 && (
        <Card className="p-4 space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-cyan-400">
            Recent Pricing & Spec Changes Detected
          </p>
          <div className="flex flex-wrap gap-2">
            {changes.slice(0, 5).map((ch) => (
              <Badge key={ch.id} tone="amber">
                {ch.entityName}: {ch.field} ({ch.previousValue ?? "—"} → {ch.newValue ?? "—"})
              </Badge>
            ))}
          </div>
        </Card>
      )}

      <div className="text-xs tw-text-muted font-mono">
        Showing {models.length} of {total} tracked models
      </div>

      {/* Models Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52" />
          ))}
        </div>
      ) : models.length === 0 ? (
        <EmptyState
          icon={<Brain className="w-6 h-6" />}
          title="No AI models match your filters"
          description="Run live source ingestion to sync the latest models from OpenRouter's public catalog, or clear your current filters."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {models.map((m) => {
            const selected = selectedIds.includes(m.id);
            return (
              <Card
                key={m.id}
                hover
                className={`p-5 flex flex-col gap-3 ${selected ? "ring-1 ring-blue-500 border-blue-500/50" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <Badge tone="blue">{m.category.replace(/_/g, " ")}</Badge>
                      {m.hasFreeTier && <Badge tone="emerald">Free Tier</Badge>}
                      {m.isOpenSource && <Badge tone="violet">Open Weight</Badge>}
                      {m.isDeprecated && <Badge tone="rose">Deprecated</Badge>}
                    </div>
                    <h3 className="text-base font-semibold tw-text-primary leading-snug line-clamp-1">
                      {m.name}
                    </h3>
                    <p className="text-xs tw-text-muted">{m.provider} · {m.sourceName}</p>
                  </div>
                  <button
                    onClick={() => toggleSelect(m.id)}
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      selected
                        ? "bg-blue-600 border-blue-500 text-white"
                        : "border-[var(--border-subtle)] hover:border-blue-400 tw-text-muted"
                    }`}
                    title="Select for comparison"
                    aria-label={`Select ${m.name} for comparison`}
                  >
                    {selected ? <Check className="w-3.5 h-3.5" /> : <GitCompare className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {m.description && (
                  <p className="text-xs tw-text-secondary line-clamp-2">{m.description}</p>
                )}

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-2.5 text-center mt-auto">
                  <div>
                    <div className="text-[10px] tw-text-muted uppercase">Context</div>
                    <div className="text-xs font-mono font-semibold tw-text-primary">
                      {formatContextWindow(m.contextWindow)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] tw-text-muted uppercase">Input /1M</div>
                    <div className="text-xs font-mono font-semibold tw-text-primary">
                      {formatPricePerMillion(m.inputPricePerM)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] tw-text-muted uppercase">Output /1M</div>
                    <div className="text-xs font-mono font-semibold tw-text-primary">
                      {formatPricePerMillion(m.outputPricePerM)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tw-text-muted">
                  <span className="truncate">
                    {m.modalities.join(" · ")} {m.releasedAt ? `· ${formatDate(m.releasedAt)}` : ""}
                  </span>
                  {m.docsUrl && (
                    <a
                      href={m.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-400 hover:underline shrink-0"
                    >
                      Docs <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Comparison Modal */}
      <Modal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        title={`Compare AI Models (${selectedModels.length})`}
        size="xl"
      >
        {selectedModels.length === 0 ? (
          <p className="text-sm tw-text-secondary">Select at least two models to compare.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="text-left py-2.5 pr-4 tw-text-muted font-medium">Attribute</th>
                  {selectedModels.map((m) => (
                    <th key={m.id} className="text-left py-2.5 px-3 tw-text-primary font-semibold min-w-[170px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate">{m.name}</span>
                        <button onClick={() => toggleSelect(m.id)} className="tw-text-muted hover:text-rose-400 cursor-pointer">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {[
                  { label: "Provider", fn: (m: AIModelItem) => m.provider },
                  { label: "Category", fn: (m: AIModelItem) => m.category.replace(/_/g, " ") },
                  { label: "Context Window", fn: (m: AIModelItem) => formatContextWindow(m.contextWindow) },
                  { label: "Input Price / 1M", fn: (m: AIModelItem) => formatPricePerMillion(m.inputPricePerM) },
                  { label: "Output Price / 1M", fn: (m: AIModelItem) => formatPricePerMillion(m.outputPricePerM) },
                  { label: "Free Tier", fn: (m: AIModelItem) => (m.hasFreeTier ? "Yes" : "No") },
                  { label: "Open Weight", fn: (m: AIModelItem) => (m.isOpenSource ? "Yes" : "Proprietary") },
                  { label: "License", fn: (m: AIModelItem) => m.license || "Unavailable" },
                  { label: "Modalities", fn: (m: AIModelItem) => m.modalities.join(", ") },
                  { label: "Pricing Verified", fn: (m: AIModelItem) => (m.pricingVerified ? "Catalog Verified" : "Unavailable") },
                  { label: "Release Date", fn: (m: AIModelItem) => formatDate(m.releasedAt) },
                  { label: "Benchmarks", fn: () => "Not published in catalog (never fabricated)" },
                ].map((row) => (
                  <tr key={row.label}>
                    <td className="py-2.5 pr-4 tw-text-muted font-medium whitespace-nowrap">{row.label}</td>
                    {selectedModels.map((m) => (
                      <td key={m.id} className="py-2.5 px-3 tw-text-primary font-mono">
                        {row.fn(m)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

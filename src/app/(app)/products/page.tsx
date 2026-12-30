"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bookmark, ExternalLink, Package, Search } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface ProductItem {
  id: string;
  name: string;
  description: string;
  companyName: string;
  category: string;
  officialUrl: string;
  pricingInfo: string | null;
  pricingModel: string;
  sourceName: string;
  launchedAt: string;
  features: string[];
}

export default function ProductsPage() {
  const { user, toast } = useApp();
  const [items, setItems] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [pricing, setPricing] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (category) params.set("category", category);
      if (pricing) params.set("pricing", pricing);
      const res = await fetch(`/api/products?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, category, pricing]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleSave = async (p: ProductItem) => {
    if (!user) {
      toast({ type: "info", title: "Sign in required", message: "Sign in to save products." });
      return;
    }
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType: "PRODUCT",
        entityId: p.id,
        title: p.name,
        url: p.officialUrl,
        sourceName: p.companyName,
      }),
    });
    if (res.ok) toast({ type: "success", title: "Product saved" });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Product & Launch Tracker"
        title="New Technology Launches"
        description="Verified product, API, cloud, and developer-tool launches extracted from official announcements. No fabricated entries."
      />

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products or companies…"
            className="pl-9"
          />
        </div>
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          {["AI_APP", "SAAS", "DEV_TOOL", "API", "FRAMEWORK", "CLOUD", "HARDWARE", "MOBILE", "AUTOMATION", "PRODUCTIVITY"].map((c) => (
            <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
          ))}
        </Select>
        <Select value={pricing} onChange={(e) => setPricing(e.target.value)}>
          <option value="">All Pricing</option>
          <option value="FREE">Free</option>
          <option value="FREEMIUM">Freemium</option>
          <option value="PAID">Paid</option>
          <option value="OPEN_SOURCE">Open Source</option>
          <option value="UNKNOWN">Not Published</option>
        </Select>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44" />)}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Package className="w-6 h-6" />}
          title="No launches detected yet"
          description="Product launches are automatically detected from official company blogs and RSS feeds during ingestion."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((p) => (
            <Card key={p.id} hover className="p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="blue">{p.category.replace(/_/g, " ")}</Badge>
                <Badge tone={p.pricingModel === "FREE" || p.pricingModel === "OPEN_SOURCE" ? "emerald" : "neutral"}>
                  {p.pricingModel === "UNKNOWN" ? "Pricing N/A" : p.pricingModel.replace(/_/g, " ")}
                </Badge>
              </div>
              <div>
                <h3 className="text-base font-semibold tw-text-primary leading-snug line-clamp-2">{p.name}</h3>
                <p className="text-xs tw-text-muted mt-0.5">{p.companyName} · {formatDate(p.launchedAt)}</p>
              </div>
              <p className="text-xs tw-text-secondary line-clamp-3 flex-1">{p.description}</p>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                <Button variant="ghost" size="sm" onClick={() => handleSave(p)}>
                  <Bookmark className="w-3.5 h-3.5" /> Save
                </Button>
                <a
                  href={p.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-400 hover:underline font-medium"
                >
                  Announcement <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

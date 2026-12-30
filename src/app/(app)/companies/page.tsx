"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus } from "lucide-react";
import { Badge, Button, Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

interface CompanyItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  logoColor: string;
  headquarters: string | null;
  isFollowing: boolean;
  counts: { articles: number; models: number; products: number };
}

export default function CompaniesPage() {
  const { user, toast } = useApp();
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/companies", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCompanies(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFollow = async (slug: string, name: string) => {
    if (!user) {
      toast({ type: "info", title: "Sign in required", message: "Sign in to follow companies." });
      return;
    }
    const res = await fetch(`/api/companies/${slug}/follow`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { following: boolean };
      setCompanies((prev) =>
        prev.map((c) => (c.slug === slug ? { ...c, isFollowing: data.following } : c))
      );
      toast({
        type: "success",
        title: data.following ? `Following ${name}` : `Unfollowed ${name}`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Company Intelligence Tracker"
        title="Global Technology Leaders"
        description="Follow key AI labs, cloud platforms, semiconductor makers, and developer ecosystems. Open any profile for timelines, models, and announcements."
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-48" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {companies.map((c) => (
            <Card key={c.slug} hover className="p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-sm"
                    style={{ backgroundColor: c.logoColor }}
                  >
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <Link href={`/companies/${c.slug}`} className="text-base font-semibold tw-text-primary hover:text-blue-400 truncate block">
                      {c.name}
                    </Link>
                    <p className="text-[11px] tw-text-muted truncate">{c.category}</p>
                  </div>
                </div>
                <Button
                  variant={c.isFollowing ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => toggleFollow(c.slug, c.name)}
                >
                  {c.isFollowing ? <><Check className="w-3.5 h-3.5 text-emerald-400" /> Following</> : <><Plus className="w-3.5 h-3.5" /> Follow</>}
                </Button>
              </div>
              <p className="text-xs tw-text-secondary line-clamp-2 flex-1">{c.description}</p>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-[11px]">
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{c.counts.articles} news</Badge>
                  <Badge tone="blue">{c.counts.models} models</Badge>
                </div>
                <Link href={`/companies/${c.slug}`} className="text-blue-400 hover:underline inline-flex items-center gap-1 font-medium">
                  Profile <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

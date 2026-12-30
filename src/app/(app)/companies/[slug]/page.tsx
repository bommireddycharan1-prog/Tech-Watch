"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, ExternalLink, Plus } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { formatContextWindow, formatDate, formatPricePerMillion } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface CompanyDetail {
  slug: string;
  name: string;
  description: string;
  website: string | null;
  blogUrl: string | null;
  githubOrg: string | null;
  headquarters: string | null;
  foundedYear: number | null;
  category: string;
  logoColor: string;
  isFollowing: boolean;
  articles: Array<{
    id: string;
    title: string;
    summary: string;
    sourceName: string;
    canonicalUrl: string;
    publishedAt: string;
    category: { name: string } | null;
  }>;
  models: Array<{
    id: string;
    name: string;
    category: string;
    contextWindow: number | null;
    inputPricePerM: number | null;
    hasFreeTier: boolean;
    docsUrl: string | null;
  }>;
  products: Array<{
    id: string;
    name: string;
    category: string;
    officialUrl: string;
    launchedAt: string;
  }>;
}

export default function CompanyProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, toast } = useApp();
  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/companies/${slug}`, { cache: "no-store" });
      if (res.ok) setCompany(await res.json());
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFollow = async () => {
    if (!user) {
      toast({ type: "info", title: "Sign in required" });
      return;
    }
    const res = await fetch(`/api/companies/${slug}/follow`, { method: "POST" });
    if (res.ok && company) {
      const data = await res.json();
      setCompany({ ...company, isFollowing: data.following });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (!company) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="tw-text-primary font-semibold">Company not found</p>
        <Link href="/companies" className="text-sm text-blue-400 hover:underline">
          ← Back to Companies
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/companies" className="inline-flex items-center gap-1.5 text-xs tw-text-secondary hover:tw-text-primary">
        <ArrowLeft className="w-3.5 h-3.5" /> All Companies
      </Link>

      <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-xl shrink-0"
            style={{ backgroundColor: company.logoColor }}
          >
            {company.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tw-text-primary">{company.name}</h1>
            <p className="text-sm tw-text-secondary max-w-2xl">{company.description}</p>
            <div className="flex flex-wrap gap-2 text-xs tw-text-muted pt-1">
              <Badge tone="blue">{company.category}</Badge>
              {company.headquarters && <Badge tone="neutral">{company.headquarters}</Badge>}
              {company.foundedYear && <Badge tone="neutral">Est. {company.foundedYear}</Badge>}
              {company.website && (
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1">
                  Website <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {company.githubOrg && (
                <a href={`https://github.com/${company.githubOrg}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1">
                  GitHub <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>
        <Button variant={company.isFollowing ? "secondary" : "primary"} onClick={toggleFollow}>
          {company.isFollowing ? <><Check className="w-4 h-4 text-emerald-400" /> Following</> : <><Plus className="w-4 h-4" /> Follow Company</>}
        </Button>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-lg font-semibold tw-text-primary">Intelligence Timeline</h2>
          {company.articles.length === 0 ? (
            <Card className="p-6 text-sm tw-text-muted">No collected announcements for {company.name} yet.</Card>
          ) : (
            <div className="space-y-3">
              {company.articles.map((a) => (
                <Card key={a.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tw-text-muted">
                    <span>{a.sourceName}</span>
                    <span className="font-mono">{formatDate(a.publishedAt)}</span>
                  </div>
                  <a href={a.canonicalUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold tw-text-primary hover:text-blue-400 block">
                    {a.title}
                  </a>
                  <p className="text-xs tw-text-secondary line-clamp-2">{a.summary}</p>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold tw-text-primary">Tracked AI Models ({company.models.length})</h3>
            {company.models.length === 0 ? (
              <p className="text-xs tw-text-muted">No linked AI models yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {company.models.map((m) => (
                  <li key={m.id} className="pb-2 border-b border-[var(--border-subtle)] last:border-0 last:pb-0">
                    <div className="font-medium tw-text-primary">{m.name}</div>
                    <div className="text-[11px] tw-text-muted font-mono">
                      {formatContextWindow(m.contextWindow)} ctx · {m.hasFreeTier ? "Free Tier" : formatPricePerMillion(m.inputPricePerM)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold tw-text-primary">Detected Launches ({company.products.length})</h3>
            {company.products.length === 0 ? (
              <p className="text-xs tw-text-muted">No product launches linked yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {company.products.map((p) => (
                  <li key={p.id}>
                    <a href={p.officialUrl} target="_blank" rel="noopener noreferrer" className="font-medium tw-text-primary hover:text-blue-400">
                      {p.name}
                    </a>
                    <div className="text-[11px] tw-text-muted">{formatDate(p.launchedAt)}</div>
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

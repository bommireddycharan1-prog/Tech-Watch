"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Search } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";

interface SearchResults {
  articles?: Array<{ id: string; title: string; sourceName: string; canonicalUrl: string }>;
  models?: Array<{ id: string; name: string; provider: string; category: string; docsUrl: string | null }>;
  companies?: Array<{ slug: string; name: string; category: string }>;
  products?: Array<{ id: string; name: string; companyName: string; officialUrl: string }>;
  repositories?: Array<{ id: string; fullName: string; language: string | null; stars: number; url: string }>;
  papers?: Array<{ id: string; title: string; primaryCat: string | null; url: string }>;
  risks?: Array<{ id: string; title: string; severity: string; advisoryUrl: string | null }>;
}

function SearchContent() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [type, setType] = useState("ALL");
  const [results, setResults] = useState<SearchResults>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const runSearch = useCallback(async (q: string, t: string) => {
    if (!q.trim()) { setResults({}); setTotal(0); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=${t}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setResults(data.results || {});
        setTotal(data.total || 0);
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

"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, ExternalLink, Eye, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/primitives";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

export default function WatchlistsPage() {
  const { user, authLoading, toast } = useApp();
  const [watchlist, setWatchlist] = useState<Array<{ id: string; entityType: string; entityId: string; label: string }>>([]);
  const [followingFeed, setFollowingFeed] = useState<Array<{ id: string; title: string; canonicalUrl: string; sourceName: string; publishedAt: string; company: { name: string } | null }>>([]);
  const [bookmarks, setBookmarks] = useState<Array<{ id: string; entityType: string; title: string; url: string | null; sourceName: string | null; createdAt: string }>>([]);
  const [history, setHistory] = useState<Array<{ id: string; readAt: string; article: { id: string; title: string; sourceName: string; canonicalUrl: string } }>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    try {
      const [wRes, bRes] = await Promise.all([
        fetch("/api/watchlists", { cache: "no-store" }),
        fetch("/api/bookmarks", { cache: "no-store" }),
      ]);
      if (wRes.ok) {
        const w = await wRes.json();
        setWatchlist(w.items || []);
        setFollowingFeed(w.followingFeed || []);
      }
      if (bRes.ok) {
        const b = await bRes.json();
        setBookmarks(b.items || []);
        setHistory(b.history || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  const removeWatch = async (id: string) => {
    await fetch(`/api/watchlists?id=${id}`, { method: "DELETE" });
    setWatchlist((prev) => prev.filter((x) => x.id !== id));
    toast({ type: "info", title: "Removed from watchlist" });
  };

  const removeBookmark = async (id: string) => {
    await fetch(`/api/bookmarks?id=${id}`, { method: "DELETE" });
    setBookmarks((prev) => prev.filter((x) => x.id !== id));
    toast({ type: "info", title: "Bookmark removed" });
  };

  if (!authLoading && !user) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Personalisation & Watchlists" title="Your Intelligence Workspace" description="Track followed companies, saved articles, and reading history." />
        <EmptyState
          icon={<Bookmark className="w-6 h-6" />}
          title="Sign in to view your watchlist"
          description="Follow companies, save products and articles, and keep your reading history synced."
          action={<Link href="/login"><Button>Sign In</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Personalisation & Watchlists"
        title="Followed Entities & Saved Intelligence"
        description="Your personalised following feed, bookmarked items, and recent reading history."
      />

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Watchlist */}
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary">Following ({watchlist.length})</h2>
            {watchlist.length === 0 ? (
              <p className="text-xs tw-text-muted">Follow companies from the <Link href="/companies" className="text-blue-400 hover:underline">Companies tracker</Link>.</p>
            ) : (
              <ul className="space-y-2">
                {watchlist.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge tone="blue">{item.entityType}</Badge>
                      {item.entityType === "COMPANY" ? (
                        <Link href={`/companies/${item.entityId}`} className="font-medium tw-text-primary hover:text-blue-400 truncate">
                          {item.label}
                        </Link>
                      ) : (
                        <span className="font-medium tw-text-primary truncate">{item.label}</span>
                      )}
                    </div>
                    <button onClick={() => removeWatch(item.id)} className="tw-text-muted hover:text-rose-400 cursor-pointer" aria-label="Unfollow">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {followingFeed.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider tw-text-muted">Following Feed</p>
                {followingFeed.slice(0, 8).map((a) => (
                  <a key={a.id} href={a.canonicalUrl} target="_blank" rel="noopener noreferrer" className="block text-xs hover:text-blue-400 tw-text-primary truncate">
                    • {a.title} <span className="tw-text-muted">({a.company?.name || a.sourceName})</span>
                  </a>
                ))}
              </div>
            )}
          </Card>

          {/* Bookmarks */}
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary">Saved Bookmarks ({bookmarks.length})</h2>
            {bookmarks.length === 0 ? (
              <p className="text-xs tw-text-muted">Click &ldquo;Save&rdquo; on any article or product to keep it here.</p>
            ) : (
              <ul className="space-y-2">
                {bookmarks.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <Badge tone="cyan">{b.entityType}</Badge>
                        <span className="text-[10px] tw-text-muted">{formatDate(b.createdAt)}</span>
                      </div>
                      {b.url ? (
                        <a href={b.url} target="_blank" rel="noopener noreferrer" className="font-medium tw-text-primary hover:text-blue-400 inline-flex items-center gap-1">
                          <span className="line-clamp-1">{b.title}</span> <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="font-medium tw-text-primary">{b.title}</span>
                      )}
                    </div>
                    <button onClick={() => removeBookmark(b.id)} className="tw-text-muted hover:text-rose-400 cursor-pointer shrink-0" aria-label="Remove bookmark">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Reading History */}
      {history.length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold tw-text-primary flex items-center gap-2">
            <Eye className="w-4 h-4 text-cyan-400" /> Recent Reading History
          </h2>
          <ul className="space-y-2 text-xs">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3">
                <a href={h.article.canonicalUrl} target="_blank" rel="noopener noreferrer" className="tw-text-primary hover:text-blue-400 truncate">
                  {h.article.title}
                </a>
                <span className="tw-text-muted font-mono shrink-0">{formatRelativeTime(h.readAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

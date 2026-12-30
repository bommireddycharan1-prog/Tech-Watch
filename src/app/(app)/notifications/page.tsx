"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/primitives";
import { formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  severity: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const { user, authLoading, setUnreadCount, toast } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setUnreadCount(data.unreadCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadCount]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  const markAllRead = async () => {
    await fetch("/api/notifications/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    toast({ type: "success", title: "All alerts marked as read" });
  };

  const markOneRead = async (id: string) => {
    await fetch("/api/notifications/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  if (!authLoading && !user) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Notifications & Alerts" title="Alert Centre" description="Security alerts, pricing changes, quota updates, and research-agent results." />
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="Sign in to view your alerts"
          description="Notifications are deduplicated and delivered per account."
          action={<Link href="/login"><Button>Sign In</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Notifications & Alerts"
        title="Alert Centre"
        description="Real-time deduplicated alerts for critical CVEs, AI pricing/quota changes, and autonomous research agent results."
        actions={
          items.some((n) => !n.isRead) ? (
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              <CheckCheck className="w-4 h-4" /> Mark All Read
            </Button>
          ) : null
        }
      />

      {loading ? (
        <div className="space-y-2.5">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="No alerts yet"
          description="Alerts appear here when high/critical security advisories, pricing changes, or research-agent matches occur."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${
                !n.isRead ? "border-blue-500/40 bg-blue-500/5" : "opacity-80"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={n.severity === "CRITICAL" ? "rose" : n.severity === "WARNING" ? "amber" : "blue"}>
                    {n.type.replace(/_/g, " ")}
                  </Badge>
                  {!n.isRead && <Badge tone="cyan">Unread</Badge>}
                  <span className="text-[11px] font-mono tw-text-muted">{formatRelativeTime(n.createdAt)}</span>
                </div>
                <h3 className="text-sm font-semibold tw-text-primary">{n.title}</h3>
                <p className="text-xs tw-text-secondary">{n.message}</p>
                {n.linkUrl && (
                  <Link href={n.linkUrl} className="text-xs text-blue-400 hover:underline inline-block pt-0.5">
                    Open module →
                  </Link>
                )}
              </div>
              {!n.isRead && (
                <Button variant="ghost" size="sm" onClick={() => markOneRead(n.id)}>
                  Mark read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

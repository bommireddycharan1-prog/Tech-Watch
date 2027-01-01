"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, Database, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, Modal, PageHeader, Skeleton, StatCard } from "@/components/ui/primitives";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: string;
}

interface AdminOverview {
  stats: {
    users: number;
    sources: number;
    enabledSources: number;
    articles: number;
    duplicatesCaught: number;
    models: number;
    repositories: number;
    papers: number;
    risks: number;
    failedRuns: number;
  };
  registeredUsers: RegisteredUser[];
  aiStatus: {
    configured: boolean;
    activeProvider: string;
    model: string | null;
    integrations: Record<string, boolean>;
  };
  recentRuns: Array<{
    id: string;
    status: string;
    itemsFetched: number;
    itemsCreated: number;
    itemsDuplicate: number;
    durationMs: number | null;
    errorMessage: string | null;
    startedAt: string;
    source: { name: string; type: string };
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    resource: string;
    createdAt: string;
    user: { email: string } | null;
  }>;
}

interface SourceRow {
  id: string;
  name: string;
  type: string;
  url: string;
  enabled: boolean;
  itemsCollected: number;
  lastSuccessAt: string | null;
  lastError: string | null;
}

export default function AdminPage() {
  const { user, authLoading, toast } = useApp();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [ingesting, setIngesting] = useState(false);
  const [usersModalOpen, setUsersModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user || user.role !== "ADMIN") { setLoading(false); return; }
    setLoading(true);
    try {
      const [oRes, sRes] = await Promise.all([
        fetch("/api/admin/overview", { cache: "no-store" }),
        fetch("/api/admin/sources", { cache: "no-store" }),
      ]);
      if (oRes.ok) setOverview(await oRes.json());
      if (sRes.ok) {
        const sd = await sRes.json();
        setSources(sd.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  const toggleSource = async (s: SourceRow) => {
    await fetch("/api/admin/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, enabled: !s.enabled }),
    });
    load();
  };

  const runIngestion = async (sourceId?: string) => {
    setIngesting(true);
    try {
      const res = await fetch("/api/ingest/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sourceId ? { sourceId } : {}),
      });
      if (res.ok) {
        toast({ type: "success", title: "Ingestion completed" });
        load();
      } else {
        toast({ type: "error", title: "Ingestion failed" });
      }
    } finally {
      setIngesting(false);
    }
  };

  if (!authLoading && (!user || user.role !== "ADMIN")) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Admin Console" title="System Administration" description="Server-side RBAC protected console." />
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="Administrator Access Required"
          description="Only accounts with the ADMIN role can view system health, manage sources, or trigger ingestion jobs."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin Console"
        title="System Health & Source Management"
        description="Monitor integrations, ingestion runs, duplicate detection, AI configuration status, and audit logs."
        actions={
          <Button onClick={() => runIngestion()} disabled={ingesting}>
            <RefreshCw className={`w-4 h-4 ${ingesting ? "animate-spin" : ""}`} />
            {ingesting ? "Running…" : "Run All Sources"}
          </Button>
        }
      />

      {loading || !overview ? (
        <Skeleton className="h-72" />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setUsersModalOpen(true)}
              className="text-left cursor-pointer rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              title="Tap to view all registered user emails"
            >
              <StatCard
                label="Registered Users"
                value={overview.stats.users}
                sublabel="Tap to view emails"
                icon={<Users className="w-4 h-4" />}
                tone="blue"
              />
            </button>
            <StatCard label="Enabled Sources" value={`${overview.stats.enabledSources}/${overview.stats.sources}`} icon={<Database className="w-4 h-4" />} tone="emerald" />
            <StatCard label="Duplicates Caught" value={overview.stats.duplicatesCaught} icon={<Activity className="w-4 h-4" />} tone="amber" />
            <StatCard label="Failed Runs" value={overview.stats.failedRuns} icon={<ShieldCheck className="w-4 h-4" />} tone={overview.stats.failedRuns > 0 ? "rose" : "emerald"} />
          </div>

          {/* Integration Status */}
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary">AI & Integration Configuration Status</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone={overview.aiStatus.configured ? "emerald" : "amber"}>
                AI Provider: {overview.aiStatus.configured ? `${overview.aiStatus.activeProvider.toUpperCase()} (${overview.aiStatus.model})` : "Not Configured (Add key in Settings)"}
              </Badge>
              {Object.entries(overview.aiStatus.integrations).map(([k, v]) => (
                <Badge key={k} tone={v ? "emerald" : "neutral"}>
                  {k.replace(/Configured$/, "")}: {v ? "Active" : "Optional / Unset"}
                </Badge>
              ))}
            </div>
          </Card>

          {/* Sources table (horizontally scrollable on mobile with zero clipping) */}
          <Card className="p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary">Data Sources ({sources.length})</h2>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="w-full min-w-[600px] text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left tw-text-muted">
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Collected</th>
                    <th className="py-2 px-3">Last Success</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {sources.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium tw-text-primary">{s.name}</div>
                        {s.lastError && <div className="text-[11px] text-rose-400 truncate max-w-xs">{s.lastError}</div>}
                      </td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">{s.type}</td>
                      <td className="py-2.5 px-3 font-mono tw-tabular">{s.itemsCollected}</td>
                      <td className="py-2.5 px-3 font-mono tw-text-muted whitespace-nowrap">{formatRelativeTime(s.lastSuccessAt)}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge tone={s.enabled ? "emerald" : "neutral"}>{s.enabled ? "Enabled" : "Disabled"}</Badge>
                      </td>
                      <td className="py-2.5 pl-3 text-right space-x-2 whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => toggleSource(s)}>
                          {s.enabled ? "Disable" : "Enable"}
                        </Button>
                        <Button size="sm" variant="secondary" disabled={ingesting} onClick={() => runIngestion(s.id)}>
                          Run
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Recent Ingestion Runs (scrollable on mobile, zero clipped columns) */}
          <Card className="p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary">Recent Ingestion History</h2>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="w-full min-w-[540px] text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left tw-text-muted">
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 whitespace-nowrap">Fetched / Created / Dup</th>
                    <th className="py-2 px-3">Duration</th>
                    <th className="py-2 pl-3">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {overview.recentRuns.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-medium tw-text-primary">{r.source.name}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <Badge tone={r.status === "SUCCESS" ? "emerald" : r.status === "FAILED" ? "rose" : "amber"}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap tw-tabular">{r.itemsFetched} / {r.itemsCreated} / {r.itemsDuplicate}</td>
                      <td className="py-2 px-3 font-mono tw-text-muted whitespace-nowrap tw-tabular">{r.durationMs ? `${r.durationMs}ms` : "—"}</td>
                      <td className="py-2 pl-3 font-mono tw-text-muted whitespace-nowrap">{formatRelativeTime(r.startedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Registered Users Emails Modal (reads directly from existing User table) */}
          <Modal
            open={usersModalOpen}
            onClose={() => setUsersModalOpen(false)}
            title={`Registered Users (${overview.registeredUsers?.length ?? overview.stats.users})`}
            size="lg"
          >
            <div className="space-y-2.5">
              {(overview.registeredUsers || []).length === 0 ? (
                <p className="text-xs tw-text-muted">No users found in the database.</p>
              ) : (
                (overview.registeredUsers || []).map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold tw-text-primary truncate">{u.name}</span>
                        <Badge tone={u.role === "ADMIN" ? "blue" : "neutral"}>{u.role}</Badge>
                        {u.emailVerified && <Badge tone="emerald">Verified</Badge>}
                      </div>
                      <p className="text-xs font-mono tw-text-secondary break-all">{u.email}</p>
                    </div>
                    <div className="text-[11px] font-mono tw-text-muted whitespace-nowrap shrink-0">
                      Joined {formatDate(u.createdAt)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, Database, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, StatCard } from "@/components/ui/primitives";
import { formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Registered Users" value={overview.stats.users} icon={<Users className="w-4 h-4" />} tone="blue" />
            <StatCard label="Enabled Sources" value={`${overview.stats.enabledSources}/${overview.stats.sources}`} icon={<Database className="w-4 h-4" />} tone="emerald" />
            <StatCard label="Duplicates Caught" value={overview.stats.duplicatesCaught} icon={<Activity className="w-4 h-4" />} tone="amber" />
            <StatCard label="Failed Runs" value={overview.stats.failedRuns} icon={<ShieldCheck className="w-4 h-4" />} tone={overview.stats.failedRuns > 0 ? "rose" : "emerald"} />
          </div>

          {/* Integration Status */}
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold tw-text-primary">AI & Integration Configuration Status</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone={overview.aiStatus.configured ? "emerald" : "amber"}>
                AI Provider: {overview.aiStatus.configured ? `${overview.aiStatus.activeProvider} (${overview.aiStatus.model})` : "Not Configured (Deterministic Mode)"}
              </Badge>
              {Object.entries(overview.aiStatus.integrations).map(([k, v]) => (
                <Badge key={k} tone={v ? "emerald" : "neutral"}>
                  {k.replace(/Configured$/, "")}: {v ? "Active" : "Optional / Unset"}
                </Badge>
              ))}
            </div>
          </Card>

          {/* Sources table */}
          <Card className="p-5 space-y-3 overflow-x-auto">
            <h2 className="text-sm font-semibold tw-text-primary">Data Sources ({sources.length})</h2>
            <table className="w-full text-xs">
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
                    <td className="py-2.5 px-3 font-mono">{s.type}</td>
                    <td className="py-2.5 px-3 font-mono">{s.itemsCollected}</td>
                    <td className="py-2.5 px-3 font-mono tw-text-muted">{formatRelativeTime(s.lastSuccessAt)}</td>
                    <td className="py-2.5 px-3">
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
          </Card>

          {/* Recent Ingestion Runs */}
          <Card className="p-5 space-y-3 overflow-x-auto">
            <h2 className="text-sm font-semibold tw-text-primary">Recent Ingestion History</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left tw-text-muted">
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Fetched / Created / Dup</th>
                  <th className="py-2 px-3">Duration</th>
                  <th className="py-2 pl-3">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {overview.recentRuns.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-medium tw-text-primary">{r.source.name}</td>
                    <td className="py-2 px-3">
                      <Badge tone={r.status === "SUCCESS" ? "emerald" : r.status === "FAILED" ? "rose" : "amber"}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 font-mono">{r.itemsFetched} / {r.itemsCreated} / {r.itemsDuplicate}</td>
                    <td className="py-2 px-3 font-mono tw-text-muted">{r.durationMs ? `${r.durationMs}ms` : "—"}</td>
                    <td className="py-2 pl-3 font-mono tw-text-muted">{formatRelativeTime(r.startedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bot, ExternalLink, Pause, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { formatRelativeTime } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

interface ResearchTaskItem {
  id: string;
  title: string;
  objective: string;
  keywords: string[];
  frequencyMinutes: number;
  notifyOnMatch: boolean;
  status: string;
  lastRunAt: string | null;
  lastResultCount: number;
  executions: Array<{
    id: string;
    status: string;
    matchesCount: number;
    summary: string;
    findings: Array<{ title: string; url: string | null; source: string; type: string; date: string }>;
    startedAt: string;
  }>;
}

export default function AgentsPage() {
  const { user, authLoading, toast } = useApp();
  const [tasks, setTasks] = useState<ResearchTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [keywords, setKeywords] = useState("");
  const [frequency, setFrequency] = useState("1440");

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/agents", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        objective,
        keywords: keywords.split(",").map((s) => s.trim()).filter(Boolean),
        frequencyMinutes: Number(frequency),
        notifyOnMatch: true,
      }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast({ type: "error", title: d.error || "Could not create agent" });
      return;
    }
    toast({ type: "success", title: "Research agent created" });
    setTitle("");
    setObjective("");
    setKeywords("");
    setCreateOpen(false);
    load();
  };

  const handleRun = async (id: string) => {
    setRunningId(id);
    try {
      const res = await fetch(`/api/agents/${id}/run`, { method: "POST" });
      if (res.ok) {
        const exec = await res.json();
        toast({
          type: exec.matchesCount > 0 ? "success" : "info",
          title: `Execution finished (${exec.status})`,
          message: exec.summary,
        });
        load();
      }
    } finally {
      setRunningId(null);
    }
  };

  const toggleStatus = async (t: ResearchTaskItem) => {
    const next = t.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    await fetch(`/api/agents/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/agents/${id}`, { method: "DELETE" });
    toast({ type: "info", title: "Research agent deleted" });
    load();
  };

  if (!authLoading && !user) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Autonomous Research Agents" title="Persistent Monitoring Tasks" description="Create natural-language monitoring agents that scan collected intelligence and log every match." />
        <EmptyState
          icon={<Bot className="w-6 h-6" />}
          title="Sign in to create research agents"
          description="Your monitoring tasks, execution logs, and alert preferences are isolated per account."
          action={<Link href="/login"><Button>Sign In</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Autonomous Research Agents"
        title="Continuous Intelligence Tasks"
        description="Define monitoring objectives in plain English. Agents scan collected news, AI models, GitHub repositories, papers, advisories, and price changes on schedule or on demand."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" /> New Research Agent
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<Bot className="w-6 h-6" />}
          title="No monitoring agents yet"
          description="Example: 'Monitor all new free AI image-generation APIs and alert me whenever a provider changes its quota.'"
          action={<Button onClick={() => setCreateOpen(true)}><Plus className="w-4 h-4" /> Create First Agent</Button>}
        />
      ) : (
        <div className="space-y-4">
          {tasks.map((t) => {
            const latest = t.executions[0];
            return (
              <Card key={t.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={t.status === "ACTIVE" ? "emerald" : "amber"}>{t.status}</Badge>
                      <Badge tone="neutral">Every {t.frequencyMinutes >= 1440 ? `${t.frequencyMinutes / 1440}d` : `${t.frequencyMinutes}m`}</Badge>
                      <Badge tone="blue">{t.lastResultCount} last matches</Badge>
                    </div>
                    <h3 className="text-base font-semibold tw-text-primary">{t.title}</h3>
                    <p className="text-xs tw-text-secondary">{t.objective}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button size="sm" onClick={() => handleRun(t.id)} disabled={runningId === t.id}>
                      <RefreshCw className={`w-3.5 h-3.5 ${runningId === t.id ? "animate-spin" : ""}`} />
                      Run Now
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => toggleStatus(t)}>
                      {t.status === "ACTIVE" ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(t.id)}>
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>

                {t.keywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {t.keywords.map((kw) => (
                      <span key={kw} className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-500/15 tw-text-secondary">
                        {kw}
                      </span>
                    ))}
                  </div>
                )}

                {latest && (
                  <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono tw-text-muted">Latest execution · {formatRelativeTime(latest.startedAt)}</span>
                      <Badge tone={latest.status === "SUCCESS" ? "emerald" : latest.status === "FAILED" ? "rose" : "neutral"}>
                        {latest.status}
                      </Badge>
                    </div>
                    <p className="text-xs tw-text-secondary">{latest.summary}</p>
                    {latest.findings?.length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {latest.findings.slice(0, 5).map((f, i) => (
                          <li key={i} className="text-xs flex items-center gap-2 truncate">
                            <Badge tone="neutral">{f.type}</Badge>
                            {f.url ? (
                              <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline truncate inline-flex items-center gap-1">
                                {f.title} <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            ) : (
                              <span className="tw-text-primary truncate">{f.title}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Research Agent" size="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium tw-text-secondary">Task title</label>
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Track Open-Source Coding Agents" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium tw-text-secondary">Research objective</label>
            <Textarea required rows={3} value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Monitor new open-source AI coding agents and free-tier LLM APIs and alert me on updates." />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium tw-text-secondary">Keywords (optional, comma-separated)</label>
            <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="coding agent, free, mcp, deepseek" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium tw-text-secondary">Execution schedule</label>
            <Select className="w-full" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
              <option value="60">Hourly</option>
              <option value="360">Every 6 hours</option>
              <option value="1440">Daily</option>
              <option value="10080">Weekly</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create Agent</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

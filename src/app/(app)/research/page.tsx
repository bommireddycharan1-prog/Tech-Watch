"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, History, Send, Sparkles, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

interface Citation {
  title: string;
  url: string | null;
  source: string;
  date: string;
  type: string;
}

interface Message {
  role: "USER" | "ASSISTANT";
  content: string;
  citations?: Citation[];
  method?: string | null;
}

interface SessionSummary {
  id: string;
  title: string;
  updatedAt: string;
  messages: Array<{ role: string; content: string; citations: Citation[]; method: string | null }>;
}

const EXAMPLE_PROMPTS = [
  "What are the most important AI developments this week?",
  "Which free AI APIs are available now?",
  "Which open-source coding agents are trending?",
  "What recent security vulnerabilities or CVEs were disclosed?",
];

function renderSafeFormattedText(text: string): React.ReactNode {
  const renderInline = (line: string, keyPrefix: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={`${keyPrefix}-${i}`} className="font-semibold tw-text-primary">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={`${keyPrefix}-${i}`} className="px-1.5 py-0.5 rounded bg-slate-500/20 font-mono text-[11px]">{part.slice(1, -1)}</code>;
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return <em key={`${keyPrefix}-${i}`} className="italic tw-text-secondary">{part.slice(1, -1)}</em>;
      }
      return <React.Fragment key={`${keyPrefix}-${i}`}>{part}</React.Fragment>;
    });
  };

  return text.split("\n").map((line, idx) => {
    if (line.trim() === "---") {
      return <hr key={idx} className="my-2 border-[var(--border-subtle)]" />;
    }
    if (!line.trim()) {
      return <div key={idx} className="h-1.5" />;
    }
    return (
      <p key={idx} className="leading-relaxed">
        {renderInline(line, String(idx))}
      </p>
    );
  });
}

export default function ResearchPage() {
  const { user, toast } = useApp();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const loadSessions = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/research/sessions", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSessions(data.items || []);
    }
  }, [user]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const ask = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q || loading) return;
    setQuestion("");
    setMessages((prev) => [...prev, { role: "USER", content: q }]);
    setLoading(true);
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, sessionId: sessionId || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: data.error || "Research query failed" });
        return;
      }
      if (data.sessionId) setSessionId(data.sessionId);
      setMessages((prev) => [
        ...prev,
        {
          role: "ASSISTANT",
          content: data.answer,
          citations: data.citations || [],
          method: data.method,
        },
      ]);
      loadSessions();
    } finally {
      setLoading(false);
    }
  };

  const deleteSession = async (id: string) => {
    await fetch(`/api/research/sessions?id=${id}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (sessionId === id) {
      setSessionId(null);
      setMessages([]);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AI Research & Analysis Engine"
        title="Grounded Technology Research"
        description="Ask questions answered strictly from collected developments, AI models, GitHub repositories, papers, and advisories — with dates and source citations."
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Session History */}
        <Card className="p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider tw-text-secondary flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" /> Saved History
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setSessionId(null); setMessages([]); }}
            >
              New
            </Button>
          </div>
          {!user ? (
            <p className="text-xs tw-text-muted">Sign in to save your research conversations.</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs tw-text-muted">No saved sessions yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-1 group">
                  <button
                    onClick={() => {
                      setSessionId(s.id);
                      setMessages(
                        s.messages.map((m) => ({
                          role: m.role as "USER" | "ASSISTANT",
                          content: m.content,
                          citations: m.citations,
                          method: m.method,
                        }))
                      );
                    }}
                    className={`flex-1 text-left text-xs px-2.5 py-2 rounded-lg truncate transition cursor-pointer ${
                      sessionId === s.id
                        ? "bg-blue-600/15 text-blue-400"
                        : "tw-text-secondary hover:bg-[var(--bg-surface-hover)]"
                    }`}
                  >
                    {s.title}
                  </button>
                  <button
                    onClick={() => deleteSession(s.id)}
                    className="p-1 opacity-0 group-hover:opacity-100 tw-text-muted hover:text-rose-400 cursor-pointer"
                    aria-label="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Chat Area */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          <Card className="p-5 min-h-[420px] flex flex-col gap-4">
            {messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 py-8">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/15 text-blue-400 flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h3 className="text-base font-semibold tw-text-primary">Ask the Intelligence Database</h3>
                  <p className="text-xs tw-text-secondary">
                    Works seamlessly with live database retrieval even without an external AI key, and upgrades automatically when you configure OpenAI, Anthropic, or Gemini.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-xl w-full pt-2">
                  {EXAMPLE_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => ask(p)}
                      className="text-left text-xs p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-blue-500/40 tw-text-secondary hover:tw-text-primary transition cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 flex-1">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-4 text-sm ${
                      m.role === "USER"
                        ? "bg-blue-600/15 border border-blue-500/25 ml-auto max-w-2xl"
                        : "bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-3"
                    }`}
                  >
                    {m.role === "ASSISTANT" && (
                      <div className="flex items-center gap-2">
                        <Badge tone={m.method === "AI" ? "emerald" : "amber"}>
                          {m.method === "AI" ? "AI Synthesized (Grounded)" : "Grounded Database Retrieval"}
                        </Badge>
                      </div>
                    )}
                    <div className="tw-text-primary leading-relaxed text-[13px] space-y-0.5">
                      {renderSafeFormattedText(m.content)}
                    </div>
                    {m.citations && m.citations.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                        <p className="text-[11px] font-mono uppercase tracking-wider tw-text-muted">
                          Sources & Citations
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {m.citations.map((c, ci) =>
                            c.url ? (
                              <a
                                key={ci}
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-blue-500/40 text-blue-400"
                              >
                                [{ci + 1}] {c.title.slice(0, 42)} ({c.date}) <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ) : (
                              <span key={ci} className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] tw-text-secondary">
                                [{ci + 1}] {c.title.slice(0, 42)} ({c.date})
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs tw-text-muted animate-pulse-subtle">
                    Searching collected intelligence and compiling citations…
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => { e.preventDefault(); ask(); }}
              className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]"
            >
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a research question about AI models, launches, repos, or security…"
                disabled={loading}
              />
              <Button type="submit" disabled={loading || !question.trim()}>
                <Send className="w-4 h-4" /> Ask
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

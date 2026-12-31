"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, Plus, Route, Save, Star, Trash2, X, Zap } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

interface ProviderDef {
  id: string;
  name: string;
  defaultModel: string;
  recommendedModels?: string[];
  needsAccountId: boolean;
  placeholder: string;
}

interface PurposeDef {
  id: string;
  name: string;
  description: string;
}

interface StoredKey {
  id: string;
  provider: string;
  label: string;
  apiKey: string;
  keyMask: string;
  model: string | null;
  accountId?: string | null;
  isActive: boolean;
  isPrimary: boolean;
  priority: number;
  lastError: string | null;
}

interface EditableDraft {
  provider: string;
  label: string;
  apiKey: string;
  model: string;
  accountId: string;
  customModel: boolean;
}

const FALLBACK_PROVIDERS: ProviderDef[] = [
  {
    id: "openai",
    name: "OpenAI",
    defaultModel: "gpt-4o-mini",
    recommendedModels: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
    needsAccountId: false,
    placeholder: "sk-...",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    recommendedModels: ["gemini-2.5-flash", "gemini-live-1", "gemini-3.8-live", "gemini-2.0-flash-live-001", "gemini-2.0-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    needsAccountId: false,
    placeholder: "AIza...",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    defaultModel: "meta/llama-3.3-70b-instruct",
    recommendedModels: [
      "meta/llama-3.3-70b-instruct",
      "meta/llama-3.1-405b-instruct",
      "meta/llama-3.1-70b-instruct",
      "nvidia/llama-3.1-nemotron-70b-instruct",
      "nvidia/llama-3.3-nemotron-super-49b-v1",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "deepseek-ai/deepseek-r1",
      "deepseek-ai/deepseek-v3",
      "qwen/qwen2.5-72b-instruct",
      "mistralai/mixtral-8x22b-instruct-v0.1",
    ],
    needsAccountId: false,
    placeholder: "nvapi-...",
  },
  {
    id: "cloudflare",
    name: "Cloudflare Workers AI",
    defaultModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    recommendedModels: [
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      "@cf/meta/llama-3.1-8b-instruct",
      "@cf/mistral/mistral-7b-instruct-v0.2-lora",
    ],
    needsAccountId: true,
    placeholder: "Cloudflare API Token...",
  },
  {
    id: "groq",
    name: "Groq",
    defaultModel: "llama-3.3-70b-versatile",
    recommendedModels: [
      "llama-3.1-8b-instant",
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "meta-llama/llama-4-scout-17b-16e-instruct",
      "llama-3.3-70b-versatile",
    ],
    needsAccountId: false,
    placeholder: "gsk_...",
  },
];

const FALLBACK_PURPOSES: PurposeDef[] = [
  {
    id: "assistant",
    name: "TechBot Voice Assistant",
    description: "Live voice replies, screen awareness, and project navigation/control.",
  },
  {
    id: "article_analysis",
    name: "Article Analysis",
    description: "News brief summaries, key points, glossary, what changed, and who is affected.",
  },
  {
    id: "research",
    name: "Research Engine",
    description: "Multi-source Q&A synthesis with citations and uncertainty notes.",
  },
];

const CUSTOM_SENTINEL = "__custom__";

function isCustomModelValue(def: ProviderDef | undefined, model: string | null | undefined): boolean {
  if (!model) return false;
  const presets = def?.recommendedModels || (def ? [def.defaultModel] : []);
  return !presets.includes(model);
}

export function AIKeysManager() {
  const { user, toast } = useApp();
  const [providers, setProviders] = useState<ProviderDef[]>(FALLBACK_PROVIDERS);
  const [purposes, setPurposes] = useState<PurposeDef[]>(FALLBACK_PURPOSES);
  const [keys, setKeys] = useState<StoredKey[]>([]);
  const [drafts, setDrafts] = useState<Record<string, EditableDraft>>({});
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [envFallback, setEnvFallback] = useState<{ geminiConfigured: boolean; openaiConfigured: boolean } | null>(null);

  const [routing, setRouting] = useState<Record<string, string>>({});
  const [savingRouting, setSavingRouting] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newProvider, setNewProvider] = useState("nvidia");
  const [newLabel, setNewLabel] = useState("");
  const [newApiKey, setNewApiKey] = useState("");
  const [newModel, setNewModel] = useState("meta/llama-3.3-70b-instruct");
  const [newCustomModel, setNewCustomModel] = useState(false);
  const [newAccountId, setNewAccountId] = useState("");
  const [newKeyVisible, setNewKeyVisible] = useState(false);
  const [newIsPrimary, setNewIsPrimary] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!user || user.role !== "ADMIN") return;
    const res = await fetch("/api/settings/ai-keys", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const loadedProviders: ProviderDef[] = data.providers?.length ? data.providers : FALLBACK_PROVIDERS;
      const loadedKeys: StoredKey[] = data.keys || [];
      setProviders(loadedProviders);
      setPurposes(data.purposes?.length ? data.purposes : FALLBACK_PURPOSES);
      setKeys(loadedKeys);
      setEnvFallback(data.envFallback || null);
      setRouting(data.routing || {});

      const nextDrafts: Record<string, EditableDraft> = {};
      for (const k of loadedKeys) {
        const def = loadedProviders.find((p) => p.id === k.provider);
        const modelVal = k.model || def?.defaultModel || "";
        nextDrafts[k.id] = {
          provider: k.provider,
          label: k.label,
          apiKey: k.apiKey || "",
          model: modelVal,
          accountId: k.accountId || "",
          customModel: isCustomModelValue(def, modelVal),
        };
      }
      setDrafts(nextDrafts);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  if (!user || user.role !== "ADMIN") {
    return null;
  }

  const getProviderDef = (id: string) => providers.find((p) => p.id === id) || providers[0];

  const updateDraft = (id: string, patch: Partial<EditableDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const isDirty = (k: StoredKey) => {
    const d = drafts[k.id];
    if (!d) return false;
    return (
      d.provider !== k.provider ||
      d.label !== k.label ||
      d.apiKey !== (k.apiKey || "") ||
      d.model !== (k.model || "") ||
      d.accountId !== (k.accountId || "")
    );
  };

  const handleTestKey = async (k: StoredKey) => {
    setTestingId(k.id);
    try {
      const res = await fetch("/api/settings/ai-keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: k.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      const ok = Boolean(data.ok);
      const message = data.message || data.error || (ok ? "Connected" : "Test failed");
      setTestResults((prev) => ({ ...prev, [k.id]: { ok, message } }));
      toast({ type: ok ? "success" : "error", title: ok ? `${k.label} OK` : `${k.label} Failed`, message });
      load();
    } finally {
      setTestingId(null);
    }
  };

  const handleSaveKey = async (k: StoredKey) => {
    const d = drafts[k.id];
    if (!d) return;
    if (!d.apiKey.trim() || d.apiKey.trim().length < 8) {
      toast({ type: "error", title: "API key must be at least 8 characters" });
      return;
    }
    setSavingId(k.id);
    try {
      const res = await fetch("/api/settings/ai-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: k.id,
          provider: d.provider,
          label: d.label.trim() || k.label,
          apiKey: d.apiKey.trim(),
          model: d.model.trim() || undefined,
          accountId: d.accountId.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ type: "error", title: data.error || "Failed to update key" });
        return;
      }
      toast({ type: "success", title: `${d.label || "Key"} updated` });
      await load();
    } finally {
      setSavingId(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      const def = getProviderDef(newProvider);
      const res = await fetch("/api/settings/ai-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: newProvider,
          label: newLabel.trim() || `Key ${keys.length + 1}`,
          apiKey: newApiKey.trim(),
          model: newModel.trim() || def.defaultModel,
          accountId: newAccountId.trim() || undefined,
          isPrimary: newIsPrimary || keys.length === 0,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ type: "error", title: d.error || "Could not save API key" });
        return;
      }
      setNewLabel("");
      setNewApiKey("");
      setNewAccountId("");
      setNewIsPrimary(false);
      setNewKeyVisible(false);
      setNewCustomModel(false);
      setShowAddForm(false);
      toast({ type: "success", title: "API key encrypted & added" });
      await load();
    } finally {
      setAdding(false);
    }
  };

  const setPrimary = async (id: string) => {
    await fetch("/api/settings/ai-keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isPrimary: true, isActive: true }),
    });
    toast({ type: "success", title: "Primary AI key updated" });
    load();
  };

  const toggleActive = async (k: StoredKey) => {
    await fetch("/api/settings/ai-keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: k.id, isActive: !k.isActive }),
    });
    load();
  };

  const remove = async (id: string) => {
    await fetch(`/api/settings/ai-keys?id=${id}`, { method: "DELETE" });
    toast({ type: "info", title: "API key removed" });
    load();
  };

  const handleSaveRouting = async () => {
    setSavingRouting(true);
    try {
      const res = await fetch("/api/settings/ai-routing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assistant: routing.assistant || "auto",
          article_analysis: routing.article_analysis || "auto",
          research: routing.research || "auto",
        }),
      });
      if (res.ok) {
        toast({ type: "success", title: "AI purpose routing saved" });
        load();
      } else {
        const d = await res.json().catch(() => ({}));
        toast({ type: "error", title: d.error || "Failed to save routing" });
      }
    } finally {
      setSavingRouting(false);
    }
  };

  const activeNewDef = getProviderDef(newProvider);

  return (
    <div className="space-y-6">
      {/* Multi-Key Manager */}
      <Card className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold tw-text-primary">
              AI API Keys (Key 1, Key 2, …)
            </h2>
          </div>
          <Badge tone="cyan">AES-256-GCM Encrypted</Badge>
        </div>
        <p className="text-xs tw-text-secondary">
          Add and edit multiple keys across OpenAI, Gemini, NVIDIA, Cloudflare, and Groq. Click the eye icon to show or hide any key. You can edit any provider, key, or model at any time.
        </p>

        {envFallback && (envFallback.geminiConfigured || envFallback.openaiConfigured) && (
          <div className="flex flex-wrap gap-2 text-[11px]">
            {envFallback.geminiConfigured && <Badge tone="emerald">ENV Fallback: Gemini Active</Badge>}
            {envFallback.openaiConfigured && <Badge tone="emerald">ENV Fallback: OpenAI Active</Badge>}
          </div>
        )}

        {/* Saved Keys List */}
        {keys.length === 0 && !showAddForm && (
          <div className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs tw-text-muted">
            No keys saved in Settings yet. Click <strong>Add Key</strong> below to add your first key (e.g. NVIDIA, Gemini, Groq, OpenAI, or Cloudflare).
          </div>
        )}

        <div className="space-y-4">
          {keys.map((k, index) => {
            const d = drafts[k.id] || {
              provider: k.provider,
              label: k.label,
              apiKey: k.apiKey || "",
              model: k.model || "",
              accountId: k.accountId || "",
              customModel: false,
            };
            const def = getProviderDef(d.provider);
            const presets = def.recommendedModels || [def.defaultModel];
            const isShown = Boolean(visibleKeys[k.id]);
            const dirty = isDirty(k);

            return (
              <div
                key={k.id}
                className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tw-text-primary">Key {index + 1}</span>
                    <Badge tone="blue">{def.name}</Badge>
                    {k.isPrimary && <Badge tone="emerald">Primary</Badge>}
                    {!k.isActive && <Badge tone="neutral">Paused</Badge>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!k.isPrimary && (
                      <Button size="sm" variant="ghost" onClick={() => setPrimary(k.id)} title="Set as primary">
                        <Star className="w-3.5 h-3.5" /> Primary
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => toggleActive(k)}>
                      {k.isActive ? "Pause" : "Enable"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(k.id)} title="Delete key">
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium tw-text-muted">AI Provider</label>
                    <Select
                      value={d.provider}
                      onChange={(e) => {
                        const nextDef = getProviderDef(e.target.value);
                        updateDraft(k.id, {
                          provider: e.target.value,
                          model: nextDef.defaultModel,
                          customModel: false,
                        });
                      }}
                      className="w-full"
                    >
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium tw-text-muted">Key Label</label>
                    <Input
                      value={d.label}
                      onChange={(e) => updateDraft(k.id, { label: e.target.value })}
                      placeholder={`Key ${index + 1}`}
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-medium tw-text-muted">API Key</label>
                    <div className="relative">
                      <Input
                        type={isShown ? "text" : "password"}
                        value={d.apiKey}
                        onChange={(e) => updateDraft(k.id, { apiKey: e.target.value })}
                        placeholder={def.placeholder}
                        className="w-full pr-10 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setVisibleKeys((prev) => ({ ...prev, [k.id]: !prev[k.id] }))}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-[var(--bg-elevated)] tw-text-muted hover:tw-text-primary transition"
                        aria-label={isShown ? "Hide API key" : "Show API key"}
                        title={isShown ? "Hide API key" : "Show API key"}
                      >
                        {isShown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-medium tw-text-muted">Model</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Select
                        value={d.customModel ? CUSTOM_SENTINEL : presets.includes(d.model) ? d.model : CUSTOM_SENTINEL}
                        onChange={(e) => {
                          if (e.target.value === CUSTOM_SENTINEL) {
                            updateDraft(k.id, { customModel: true });
                          } else {
                            updateDraft(k.id, { customModel: false, model: e.target.value });
                          }
                        }}
                        className="w-full"
                      >
                        {presets.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                        <option value={CUSTOM_SENTINEL}>Custom model…</option>
                      </Select>
                      {(d.customModel || !presets.includes(d.model)) && (
                        <Input
                          value={d.model}
                          onChange={(e) => updateDraft(k.id, { model: e.target.value })}
                          placeholder="Enter custom model ID"
                          className="font-mono text-xs"
                        />
                      )}
                    </div>
                  </div>

                  {def.needsAccountId && (
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-medium tw-text-muted">Cloudflare Account ID</label>
                      <Input
                        value={d.accountId}
                        onChange={(e) => updateDraft(k.id, { accountId: e.target.value })}
                        placeholder="Cloudflare Account ID"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] tw-text-muted font-mono min-w-0">
                    {testResults[k.id] ? (
                      <span className={testResults[k.id].ok ? "text-emerald-400" : "text-rose-400"}>
                        {testResults[k.id].ok ? "✓ " : "✗ "}
                        {testResults[k.id].message}
                      </span>
                    ) : k.lastError ? (
                      <span className="text-rose-400">Last error: {k.lastError}</span>
                    ) : (
                      <span>Active model: {k.model || def.defaultModel}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={testingId === k.id || dirty}
                      onClick={() => handleTestKey(k)}
                      title={dirty ? "Save changes first to test" : "Test connection"}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {testingId === k.id ? "Testing…" : "Test Key"}
                    </Button>
                    <Button
                      size="sm"
                      variant={dirty ? "primary" : "secondary"}
                      disabled={!dirty || savingId === k.id}
                      onClick={() => handleSaveKey(k)}
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingId === k.id ? "Saving…" : dirty ? "Save Changes" : "Saved"}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Key Trigger / Inline Form */}
        {!showAddForm ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const def = getProviderDef(newProvider);
              setNewLabel(`Key ${keys.length + 1}`);
              setNewModel(def.defaultModel);
              setNewCustomModel(false);
              setShowAddForm(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add Key
          </Button>
        ) : (
          <form
            onSubmit={handleAdd}
            className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-blue-500/40 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tw-text-primary">Add Key {keys.length + 1}</span>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="p-1 rounded hover:bg-[var(--bg-elevated)] tw-text-muted"
                aria-label="Cancel adding key"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium tw-text-muted">AI Provider</label>
                <Select
                  value={newProvider}
                  onChange={(e) => {
                    const nextDef = getProviderDef(e.target.value);
                    setNewProvider(e.target.value);
                    setNewModel(nextDef.defaultModel);
                    setNewCustomModel(false);
                  }}
                  className="w-full"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium tw-text-muted">Key Label</label>
                <Input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={`Key ${keys.length + 1}`}
                  required
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-medium tw-text-muted">API Key</label>
                <div className="relative">
                  <Input
                    type={newKeyVisible ? "text" : "password"}
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    placeholder={activeNewDef.placeholder}
                    required
                    className="w-full pr-10 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setNewKeyVisible((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-[var(--bg-elevated)] tw-text-muted hover:tw-text-primary transition"
                    aria-label={newKeyVisible ? "Hide API key" : "Show API key"}
                  >
                    {newKeyVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-medium tw-text-muted">Model</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select
                    value={
                      newCustomModel
                        ? CUSTOM_SENTINEL
                        : (activeNewDef.recommendedModels || [activeNewDef.defaultModel]).includes(newModel)
                        ? newModel
                        : CUSTOM_SENTINEL
                    }
                    onChange={(e) => {
                      if (e.target.value === CUSTOM_SENTINEL) {
                        setNewCustomModel(true);
                      } else {
                        setNewCustomModel(false);
                        setNewModel(e.target.value);
                      }
                    }}
                    className="w-full"
                  >
                    {(activeNewDef.recommendedModels || [activeNewDef.defaultModel]).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                    <option value={CUSTOM_SENTINEL}>Custom model…</option>
                  </Select>
                  {newCustomModel && (
                    <Input
                      value={newModel}
                      onChange={(e) => setNewModel(e.target.value)}
                      placeholder="Enter custom model ID"
                      className="font-mono text-xs"
                    />
                  )}
                </div>
              </div>

              {activeNewDef.needsAccountId && (
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-medium tw-text-muted">Cloudflare Account ID</label>
                  <Input
                    value={newAccountId}
                    onChange={(e) => setNewAccountId(e.target.value)}
                    placeholder="Cloudflare Account ID (required)"
                    required
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs tw-text-secondary cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={newIsPrimary}
                  onChange={(e) => setNewIsPrimary(e.target.checked)}
                  className="accent-blue-600"
                />
                Set as Primary Key
              </label>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button type="submit" disabled={adding}>
                <Save className="w-4 h-4" /> {adding ? "Saving…" : "Save Key"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Per-Purpose Strict Routing Selector */}
      <Card className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold tw-text-primary">
              AI Purpose Routing (Strict Per-Route Selection)
            </h2>
          </div>
          <Badge tone="emerald">Strict Mode</Badge>
        </div>
        <p className="text-xs tw-text-secondary">
          Choose exactly which saved key handles each AI feature in TECH WATCH. When a specific key is selected for a feature, responses for that route come <strong>only</strong> from that key and provider (no silent switching). Choose <strong>Auto</strong> to use your Primary key with automatic failover.
        </p>

        <div className="space-y-3">
          {purposes.map((purpose) => (
            <div
              key={purpose.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
            >
              <div className="space-y-0.5">
                <div className="text-xs font-semibold tw-text-primary">{purpose.name}</div>
                <div className="text-[11px] tw-text-muted">{purpose.description}</div>
              </div>
              <Select
                value={routing[purpose.id] || "auto"}
                onChange={(e) => setRouting((prev) => ({ ...prev, [purpose.id]: e.target.value }))}
                className="w-full sm:w-72"
              >
                <option value="auto">Auto (Primary + Failover Pool)</option>
                {keys.map((k, idx) => {
                  const pDef = getProviderDef(k.provider);
                  return (
                    <option key={k.id} value={k.id}>
                      Key {idx + 1} — {pDef.name} ({k.model || pDef.defaultModel}){!k.isActive ? " [Paused]" : ""}
                    </option>
                  );
                })}
                {envFallback?.geminiConfigured && (
                  <option value="env:gemini">ENV — Google Gemini</option>
                )}
                {envFallback?.openaiConfigured && (
                  <option value="env:openai">ENV — OpenAI</option>
                )}
              </Select>
            </div>
          ))}
        </div>

        <Button onClick={handleSaveRouting} disabled={savingRouting}>
          <Save className="w-4 h-4" /> {savingRouting ? "Saving…" : "Save Routing"}
        </Button>
      </Card>
    </div>
  );
}

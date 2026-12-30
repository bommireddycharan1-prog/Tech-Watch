"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Star, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

interface ProviderDef {
  id: string;
  name: string;
  defaultModel: string;
  needsAccountId: boolean;
  placeholder: string;
}

interface StoredKey {
  id: string;
  provider: string;
  label: string;
  keyMask: string;
  model: string | null;
  isActive: boolean;
  isPrimary: boolean;
  priority: number;
  lastError: string | null;
}

export function AIKeysManager() {
  const { user, toast } = useApp();
  const [providers, setProviders] = useState<ProviderDef[]>([]);
  const [keys, setKeys] = useState<StoredKey[]>([]);
  const [envFallback, setEnvFallback] = useState<{ geminiConfigured: boolean; openaiConfigured: boolean } | null>(null);

  const [provider, setProvider] = useState("gemini");
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [accountId, setAccountId] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user || user.role !== "ADMIN") return;
    const res = await fetch("/api/settings/ai-keys", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setProviders(data.providers || []);
      setKeys(data.keys || []);
      setEnvFallback(data.envFallback || null);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  if (!user || user.role !== "ADMIN") {
    return null;
  }

  const activeDef = providers.find((p) => p.id === provider);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings/ai-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          label: label.trim() || `${provider} key`,
          apiKey: apiKey.trim(),
          model: model.trim() || undefined,
          accountId: accountId.trim() || undefined,
          isPrimary,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ type: "error", title: d.error || "Could not save API key" });
        return;
      }
      setLabel("");
      setApiKey("");
      setModel("");
      setAccountId("");
      setIsPrimary(false);
      toast({ type: "success", title: "API key encrypted & added to pool" });
      load();
    } finally {
      setSaving(false);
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

  return (
    <Card className="p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-blue-400" />
          <h2 className="text-sm font-semibold tw-text-primary">
            Multi-Key AI Providers (OpenAI, Gemini, NVIDIA, Cloudflare, Groq)
          </h2>
        </div>
        <Badge tone="cyan">Auto-Failover Pool</Badge>
      </div>
      <p className="text-xs tw-text-secondary">
        Add multiple API keys across providers. Keys are encrypted at rest with AES-256-GCM and never shown again. TechBot &amp; AI analysis use your primary key first and automatically switch to the next key if a limit is hit.
      </p>

      {envFallback && (envFallback.geminiConfigured || envFallback.openaiConfigured) && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          {envFallback.geminiConfigured && <Badge tone="emerald">ENV Fallback: Gemini Active</Badge>}
          {envFallback.openaiConfigured && <Badge tone="emerald">ENV Fallback: OpenAI Active</Badge>}
        </div>
      )}

      {/* Saved Keys */}
      {keys.length > 0 && (
        <div className="space-y-2">
          {keys.map((k) => (
            <div
              key={k.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">{k.provider.toUpperCase()}</Badge>
                  <span className="font-semibold tw-text-primary">{k.label}</span>
                  <span className="font-mono tw-text-muted">{k.keyMask}</span>
                  {k.isPrimary && <Badge tone="emerald">Primary</Badge>}
                  {!k.isActive && <Badge tone="neutral">Paused</Badge>}
                </div>
                <div className="text-[11px] tw-text-muted font-mono">
                  Model: {k.model || "default"}
                  {k.lastError && <span className="text-rose-400 ml-2">Last err: {k.lastError}</span>}
                </div>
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
                <Button size="sm" variant="ghost" onClick={() => remove(k.id)}>
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Key Form */}
      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
        <Select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full">
          {(providers.length > 0
            ? providers
            : [
                { id: "openai", name: "OpenAI", defaultModel: "gpt-4o-mini", needsAccountId: false, placeholder: "sk-..." },
                { id: "gemini", name: "Google Gemini", defaultModel: "gemini-2.5-flash", needsAccountId: false, placeholder: "AIza..." },
                { id: "nvidia", name: "NVIDIA NIM", defaultModel: "meta/llama-3.3-70b-instruct", needsAccountId: false, placeholder: "nvapi-..." },
                { id: "cloudflare", name: "Cloudflare Workers AI", defaultModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", needsAccountId: true, placeholder: "Token..." },
                { id: "groq", name: "Groq", defaultModel: "llama-3.3-70b-versatile", needsAccountId: false, placeholder: "gsk_..." },
              ]
          ).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (e.g. Groq Key #2)" required />
        <Input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={activeDef?.placeholder || "Paste API key"}
          required
          className="sm:col-span-2 font-mono"
        />
        <Input
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder={`Model (default: ${activeDef?.defaultModel || "auto"})`}
        />
        {activeDef?.needsAccountId ? (
          <Input
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            placeholder="Cloudflare Account ID (required)"
            required
          />
        ) : (
          <label className="flex items-center gap-2 text-xs tw-text-secondary cursor-pointer px-1">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="accent-blue-600"
            />
            Set as Primary Key
          </label>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={saving}>
            <Plus className="w-4 h-4" /> {saving ? "Saving…" : "Add API Key"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

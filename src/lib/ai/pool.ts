import { prisma } from "../db";
import { logger } from "../logger";
import { getEnv } from "../env";
import { decryptApiKey } from "./crypto";
import { OpenAIProvider } from "./openai";
import { GeminiProvider } from "./gemini";
import type { AIProvider } from "./types";

export const SUPPORTED_PROVIDERS = [
  {
    id: "openai",
    name: "OpenAI",
    defaultModel: "gpt-4o-mini",
    defaultBaseUrl: "https://api.openai.com/v1",
    needsAccountId: false,
    placeholder: "sk-...",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    defaultBaseUrl: null,
    needsAccountId: false,
    placeholder: "AIza...",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    defaultModel: "meta/llama-3.3-70b-instruct",
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
    needsAccountId: false,
    placeholder: "nvapi-...",
  },
  {
    id: "cloudflare",
    name: "Cloudflare Workers AI",
    defaultModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    defaultBaseUrl: "https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1",
    needsAccountId: true,
    placeholder: "Cloudflare API Token...",
  },
  {
    id: "groq",
    name: "Groq",
    defaultModel: "llama-3.3-70b-versatile",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    needsAccountId: false,
    placeholder: "gsk_...",
  },
] as const;

export type SupportedProviderId = (typeof SUPPORTED_PROVIDERS)[number]["id"];

export interface ResolvedKeyCandidate {
  id: string | null; // null = env fallback
  provider: SupportedProviderId;
  label: string;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

function buildProviderInstance(candidate: ResolvedKeyCandidate): AIProvider {
  if (candidate.provider === "gemini") {
    return new GeminiProvider({ apiKey: candidate.apiKey, model: candidate.model });
  }
  return new OpenAIProvider({
    apiKey: candidate.apiKey,
    baseUrl: candidate.baseUrl,
    model: candidate.model,
  });
}

export async function getOrderedKeyCandidates(): Promise<ResolvedKeyCandidate[]> {
  const candidates: ResolvedKeyCandidate[] = [];

  try {
    const dbKeys = await prisma.aIKeyConfig.findMany({
      where: { isActive: true },
      orderBy: [{ isPrimary: "desc" }, { priority: "asc" }, { createdAt: "asc" }],
    });

    for (const k of dbKeys) {
      const def = SUPPORTED_PROVIDERS.find((p) => p.id === k.provider);
      if (!def) continue;
      try {
        const apiKey = decryptApiKey(k.apiKeyEnc);
        let baseUrl = k.baseUrl || def.defaultBaseUrl || undefined;
        if (k.provider === "cloudflare" && k.accountId && baseUrl) {
          baseUrl = baseUrl.replace("{accountId}", encodeURIComponent(k.accountId.trim()));
        }
        candidates.push({
          id: k.id,
          provider: def.id,
          label: k.label,
          apiKey,
          model: k.model || def.defaultModel,
          baseUrl,
        });
      } catch {
        logger.warn("Failed to decrypt stored AI key", { keyId: k.id, provider: k.provider });
      }
    }
  } catch {
    // Table may not exist yet during first-time setup
  }

  // Append env fallbacks after user-managed DB keys
  const env = getEnv();
  if (env.GEMINI_API_KEY) {
    candidates.push({
      id: null,
      provider: "gemini",
      label: "ENV Gemini",
      apiKey: env.GEMINI_API_KEY,
      model: env.AI_MODEL || "gemini-2.5-flash",
    });
  }
  if (env.OPENAI_API_KEY) {
    candidates.push({
      id: null,
      provider: "openai",
      label: "ENV OpenAI",
      apiKey: env.OPENAI_API_KEY,
      model: env.AI_MODEL || "gpt-4o-mini",
      baseUrl: env.AI_BASE_URL || "https://api.openai.com/v1",
    });
  }

  return candidates;
}

/**
 * Sends a prompt using the active primary key and automatically fails over across
 * multiple configured keys/providers on rate limits or transient errors.
 */
export async function generateWithKeyPool(params: {
  system: string;
  user: string;
  jsonMode?: boolean;
}): Promise<{ text: string; provider: string; model: string; label: string } | null> {
  const candidates = await getOrderedKeyCandidates();
  if (candidates.length === 0) return null;

  for (const cand of candidates) {
    try {
      let text = "";
      if (cand.provider === "gemini") {
        const modelChoices = Array.from(
          new Set([cand.model, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"])
        );
        let lastErr = "";
        for (const modelName of modelChoices) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(cand.apiKey)}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${params.system}\n\n${params.user}` }] }],
              generationConfig: {
                temperature: 0.45,
                maxOutputTokens: 450,
              },
            }),
            signal: AbortSignal.timeout(20_000),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
            if (text) {
              if (cand.id) {
                await prisma.aIKeyConfig
                  .update({ where: { id: cand.id }, data: { lastUsedAt: new Date(), lastError: null } })
                  .catch(() => {});
              }
              return { text, provider: cand.provider, model: modelName, label: cand.label };
            }
          } else {
            lastErr = `Gemini ${modelName} HTTP ${res.status}`;
            if (res.status === 401 || res.status === 403) break;
          }
        }
        throw new Error(lastErr || "Gemini returned empty response");
      } else {
        const base = (cand.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
        const res = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cand.apiKey}`,
          },
          body: JSON.stringify({
            model: cand.model,
            temperature: 0.25,
            messages: [
              { role: "system", content: params.system },
              { role: "user", content: params.user },
            ],
            ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
          }),
          signal: AbortSignal.timeout(25_000),
        });
        if (!res.ok) {
          throw new Error(`${cand.provider} HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        text = data.choices?.[0]?.message?.content?.trim() || "";
      }

      if (cand.id) {
        await prisma.aIKeyConfig
          .update({ where: { id: cand.id }, data: { lastUsedAt: new Date(), lastError: null } })
          .catch(() => {});
      }

      return { text, provider: cand.provider, model: cand.model, label: cand.label };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn("AI key failed; failing over to next key", {
        provider: cand.provider,
        label: cand.label,
        error: msg,
      });
      if (cand.id) {
        await prisma.aIKeyConfig
          .update({ where: { id: cand.id }, data: { lastError: msg.slice(0, 200) } })
          .catch(() => {});
      }
    }
  }

  return null;
}

export { buildProviderInstance };

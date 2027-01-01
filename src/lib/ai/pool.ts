import { prisma } from "../db";
import { logger } from "../logger";
import { getEnv } from "../env";
import { decryptApiKey } from "./crypto";
import { OpenAIProvider } from "./openai";
import { GeminiProvider } from "./gemini";
import type { AIProvider } from "./types";

export const ROUTING_PROVIDER_KEY = "__routing__";

export const SUPPORTED_PROVIDERS = [
  {
    id: "openai",
    name: "OpenAI",
    defaultModel: "gpt-4o-mini",
    recommendedModels: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
    defaultBaseUrl: "https://api.openai.com/v1",
    needsAccountId: false,
    placeholder: "sk-...",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    recommendedModels: [
      "gemini-2.5-flash",
      "gemini-live-1",
      "gemini-3.8-live",
      "gemini-2.0-flash-live-001",
      "gemini-2.0-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.5-pro",
    ],
    defaultBaseUrl: null,
    needsAccountId: false,
    placeholder: "AIza...",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    defaultModel: "meta/llama-3.3-70b-instruct",
    recommendedModels: [
      "meta/llama-3.3-70b-instruct",
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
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
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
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
    defaultBaseUrl: "https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1",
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
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    needsAccountId: false,
    placeholder: "gsk_...",
  },
] as const;

export const AI_PURPOSES = [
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
] as const;

export type SupportedProviderId = (typeof SUPPORTED_PROVIDERS)[number]["id"];
export type AIPurposeId = (typeof AI_PURPOSES)[number]["id"];
export type AIRoutingMap = Partial<Record<AIPurposeId, string>>;

export interface ResolvedKeyCandidate {
  id: string; // DB CUID or "env:gemini" / "env:openai"
  provider: SupportedProviderId;
  label: string;
  apiKey: string;
  model: string;
  baseUrl?: string;
  isEnv?: boolean;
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

export async function getAIRouting(): Promise<AIRoutingMap> {
  try {
    const row = await prisma.aIKeyConfig.findFirst({
      where: { provider: ROUTING_PROVIDER_KEY },
      select: { apiKeyEnc: true },
    });
    if (!row?.apiKeyEnc) return {};
    const parsed = JSON.parse(row.apiKeyEnc) as Record<string, unknown>;
    const clean: AIRoutingMap = {};
    for (const p of AI_PURPOSES) {
      const val = parsed[p.id];
      if (typeof val === "string" && val.trim() && val !== "auto") {
        clean[p.id] = val.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export async function saveAIRouting(routes: AIRoutingMap): Promise<AIRoutingMap> {
  const clean: AIRoutingMap = {};
  for (const p of AI_PURPOSES) {
    const val = routes[p.id];
    if (typeof val === "string" && val.trim() && val !== "auto") {
      clean[p.id] = val.trim();
    }
  }

  const existing = await prisma.aIKeyConfig.findFirst({
    where: { provider: ROUTING_PROVIDER_KEY },
    select: { id: true },
  });

  if (existing) {
    await prisma.aIKeyConfig.update({
      where: { id: existing.id },
      data: { apiKeyEnc: JSON.stringify(clean), isActive: false, isPrimary: false },
    });
  } else {
    await prisma.aIKeyConfig.create({
      data: {
        provider: ROUTING_PROVIDER_KEY,
        label: "AI_PURPOSE_ROUTING",
        apiKeyEnc: JSON.stringify(clean),
        keyMask: "routing",
        isActive: false,
        isPrimary: false,
        priority: 999,
      },
    });
  }

  return clean;
}

export async function getOrderedKeyCandidates(includePaused = false): Promise<ResolvedKeyCandidate[]> {
  const candidates: ResolvedKeyCandidate[] = [];

  try {
    const dbKeys = await prisma.aIKeyConfig.findMany({
      where: {
        provider: { not: ROUTING_PROVIDER_KEY },
        ...(includePaused ? {} : { isActive: true }),
      },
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
      id: "env:gemini",
      provider: "gemini",
      label: "ENV Gemini",
      apiKey: env.GEMINI_API_KEY,
      model: env.AI_MODEL || "gemini-2.5-flash",
      isEnv: true,
    });
  }
  if (env.OPENAI_API_KEY) {
    candidates.push({
      id: "env:openai",
      provider: "openai",
      label: "ENV OpenAI",
      apiKey: env.OPENAI_API_KEY,
      model: env.AI_MODEL || "gpt-4o-mini",
      baseUrl: env.AI_BASE_URL || "https://api.openai.com/v1",
      isEnv: true,
    });
  }

  return candidates;
}

export interface KeyPoolResult {
  text: string;
  provider: string;
  model: string;
  label: string;
  strictRouted?: boolean;
  error?: string;
}

/**
 * Sends a prompt using either:
 *  - STRICT per-purpose routed key (if configured in Settings -> AI Purpose Routing)
 *  - OR the ordered active key pool with automatic failover when set to Auto.
 */
export async function generateWithKeyPool(params: {
  system: string;
  user: string;
  jsonMode?: boolean;
  purpose?: AIPurposeId;
}): Promise<KeyPoolResult | null> {
  const routes = params.purpose ? await getAIRouting() : {};
  const pinnedKeyId = params.purpose ? routes[params.purpose] : undefined;

  let candidates: ResolvedKeyCandidate[];
  const strictRouted = Boolean(pinnedKeyId);

  if (pinnedKeyId) {
    // Check active keys first; if missing, check paused keys so we return a clear reason
    const allActive = await getOrderedKeyCandidates(false);
    candidates = allActive.filter((c) => c.id === pinnedKeyId);
    if (candidates.length === 0) {
      const allIncludingPaused = await getOrderedKeyCandidates(true);
      const pausedMatch = allIncludingPaused.find((c) => c.id === pinnedKeyId);
      const reason = pausedMatch
        ? `The key "${pausedMatch.label}" (${pausedMatch.provider.toUpperCase()}) selected in Settings is paused. Click Enable in Settings.`
        : "The AI key selected in Settings was not found. Please re-select a key under Settings → AI Purpose Routing.";
      logger.warn("Strict AI route key not active or not found", {
        purpose: params.purpose,
        pinnedKeyId,
        reason,
      });
      return {
        text: "",
        provider: pausedMatch?.provider || "settings",
        model: pausedMatch?.model || "",
        label: pausedMatch?.label || "selected key",
        strictRouted: true,
        error: reason,
      };
    }
  } else {
    candidates = await getOrderedKeyCandidates(false);
    if (candidates.length === 0) return null;
  }

  const allErrors: string[] = [];
  let lastCand: ResolvedKeyCandidate | null = null;

  for (const cand of candidates) {
    try {
      let text = "";
      if (cand.provider === "gemini") {
        // Live-only WebSocket models (gemini-live-1, gemini-3.8-live, gemini-2.0-flash-live-001)
        // cannot be invoked on REST generateContent; fall back to active REST Gemini models on the SAME key.
        const isLiveOnly = /-live\b|live-/i.test(cand.model);
        const modelChoices = Array.from(
          new Set(
            [
              ...(isLiveOnly ? [] : [cand.model]),
              "gemini-2.5-flash",
              "gemini-2.0-flash",
              "gemini-2.5-flash-lite",
            ]
          )
        );
        const errors: string[] = [];
        for (const modelName of modelChoices) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(cand.apiKey)}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: params.system }] },
              contents: [{ role: "user", parts: [{ text: params.user }] }],
              generationConfig: {
                temperature: params.jsonMode ? 0.2 : 0.45,
                maxOutputTokens: 4096,
              },
            }),
            signal: AbortSignal.timeout(45_000),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              candidates?: Array<{
                content?: { parts?: Array<{ text?: string; thought?: boolean }> };
                finishReason?: string;
              }>;
              promptFeedback?: { blockReason?: string };
            };
            const parts = data.candidates?.[0]?.content?.parts || [];
            text = parts
              .filter((p) => typeof p.text === "string" && !p.thought)
              .map((p) => p.text)
              .join("")
              .trim();
            if (!text && parts.length > 0) {
              text = parts
                .map((p) => p.text || "")
                .join("")
                .trim();
            }
            if (text) {
              if (!cand.isEnv) {
                await prisma.aIKeyConfig
                  .update({ where: { id: cand.id }, data: { lastUsedAt: new Date(), lastError: null } })
                  .catch(() => {});
              }
              return {
                text,
                provider: cand.provider,
                model: modelName,
                label: cand.label,
                strictRouted,
              };
            }
            errors.push(
              `${modelName}: empty (${data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason || "no text"})`
            );
          } else {
            const errBody = await res.text().catch(() => "");
            let shortMsg = `HTTP ${res.status}`;
            try {
              const parsed = JSON.parse(errBody) as { error?: { message?: string } };
              if (parsed.error?.message) shortMsg = `HTTP ${res.status} (${parsed.error.message.slice(0, 70)})`;
            } catch {
              if (errBody) shortMsg = `HTTP ${res.status} (${errBody.slice(0, 60)})`;
            }
            errors.push(`${modelName}: ${shortMsg}`);
            if (res.status === 401 || res.status === 403) break;
          }
        }
        throw new Error(errors.join(" | ") || "Gemini returned empty response");
      } else {
        const base = (cand.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
        // For Groq, if the selected model returns 404 (deprecated/unavailable on account),
        // automatically retry current Groq models on the SAME key so strict routing still works.
        const modelCandidates =
          cand.provider === "groq"
            ? Array.from(
                new Set([
                  cand.model,
                  "llama-3.1-8b-instant",
                  "openai/gpt-oss-120b",
                  "openai/gpt-oss-20b",
                  "meta-llama/llama-4-scout-17b-16e-instruct",
                ])
              )
            : [cand.model];

        let usedModel = cand.model;
        let lastOpenAiErr = "";
        for (const mName of modelCandidates) {
          usedModel = mName;
          const payload: Record<string, unknown> = {
            model: mName,
            temperature: params.jsonMode ? 0.2 : 0.35,
            max_tokens: 2048,
            messages: [
              { role: "system", content: params.system },
              { role: "user", content: params.user },
            ],
          };
          // Reasoning / VL models (e.g. openai/gpt-oss-*, deepseek-r1, nemotron-*) can return
          // empty/broken JSON when forced into response_format: json_object.
          const isReasoningModel = /gpt-oss|deepseek-r1|nemotron|qwq|o1-|o3-/i.test(mName);
          if (params.jsonMode && (cand.provider === "openai" || cand.provider === "groq") && !isReasoningModel) {
            payload.response_format = { type: "json_object" };
          }
          let res: Response;
          try {
            res = await fetch(`${base}/chat/completions`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${cand.apiKey}`,
              },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(60_000),
            });
          } catch (fetchErr) {
            const isTimeout =
              fetchErr instanceof Error &&
              (fetchErr.name === "TimeoutError" || fetchErr.name === "AbortError" || /timeout|abort/i.test(fetchErr.message));
            if (isTimeout) {
              throw new Error(
                `${cand.provider.toUpperCase()} (${mName}) timed out after 60s — try a faster model like meta/llama-3.3-70b-instruct`
              );
            }
            throw fetchErr;
          }
          if (!res.ok) {
            const errBody = await res.text().catch(() => "");
            lastOpenAiErr = `${cand.provider} HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 140)}` : ""}`;
            if (cand.provider === "groq" && res.status === 404) {
              continue;
            }
            throw new Error(lastOpenAiErr);
          }
          const data = (await res.json()) as {
            choices?: Array<{
              message?: {
                content?: string | Array<{ type?: string; text?: string }> | null;
                reasoning_content?: string | null;
              };
            }>;
          };
          const msgObj = data.choices?.[0]?.message;
          const rawContent = Array.isArray(msgObj?.content)
            ? msgObj.content.map((p) => (typeof p?.text === "string" ? p.text : "")).join("")
            : typeof msgObj?.content === "string"
              ? msgObj.content
              : "";
          // Strip <think>...</think> reasoning blocks emitted by Nemotron / DeepSeek / Qwen / GPT-OSS
          const strippedContent = rawContent
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .replace(/<think>[\s\S]*$/gi, "")
            .trim();
          text = strippedContent || (msgObj?.reasoning_content?.trim() ?? "");
          if (!text) {
            throw new Error(`${cand.provider} (${mName}) returned empty response`);
          }
          break;
        }
        if (!text) {
          throw new Error(lastOpenAiErr || `${cand.provider} returned empty response`);
        }
        cand.model = usedModel;
      }

      if (!cand.isEnv) {
        await prisma.aIKeyConfig
          .update({ where: { id: cand.id }, data: { lastUsedAt: new Date(), lastError: null } })
          .catch(() => {});
      }

      return {
        text,
        provider: cand.provider,
        model: cand.model,
        label: cand.label,
        strictRouted,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastCand = cand;
      allErrors.push(`${cand.label} (${cand.provider}): ${msg}`);
      logger.warn(strictRouted ? "Strict routed AI key failed" : "AI key failed; failing over to next key", {
        provider: cand.provider,
        label: cand.label,
        purpose: params.purpose,
        error: msg,
      });
      if (!cand.isEnv) {
        await prisma.aIKeyConfig
          .update({ where: { id: cand.id }, data: { lastError: msg.slice(0, 200) } })
          .catch(() => {});
      }
      if (strictRouted) {
        return {
          text: "",
          provider: cand.provider,
          model: cand.model,
          label: cand.label,
          strictRouted: true,
          error: msg.slice(0, 220),
        };
      }
    }
  }

  if (lastCand && allErrors.length > 0) {
    return {
      text: "",
      provider: lastCand.provider,
      model: lastCand.model,
      label: lastCand.label,
      strictRouted: false,
      error: allErrors.join(" | ").slice(0, 320),
    };
  }

  return null;
}

export { buildProviderInstance };

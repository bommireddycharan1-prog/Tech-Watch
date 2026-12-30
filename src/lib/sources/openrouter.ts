import { sanitizeExternalUrl } from "../security";
import { truncate } from "../utils";
import { FETCH_HEADERS, type AdapterResult, type NormalizedAIModelInput } from "./types";

interface OpenRouterModel {
  id: string;
  name?: string;
  created?: number;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

function classifyModel(m: OpenRouterModel): NormalizedAIModelInput["category"] {
  const idLower = m.id.toLowerCase();
  const nameLower = (m.name || "").toLowerCase();
  const descLower = (m.description || "").toLowerCase();
  const text = `${idLower} ${nameLower} ${descLower}`;

  if (idLower.includes("embed") || nameLower.includes("embed")) return "EMBEDDING";
  if (idLower.includes("coder") || idLower.includes("codex") || text.includes("coding model") || text.includes("code generation")) return "CODING";
  if (idLower.includes("image") || idLower.includes("flux") || idLower.includes("sdxl") || idLower.includes("imagen")) return "IMAGE_GEN";
  if (idLower.includes("video") || idLower.includes("veo") || idLower.includes("sora")) return "VIDEO_GEN";
  if (idLower.includes("whisper") || idLower.includes("audio") || idLower.includes("speech") || idLower.includes("tts")) return "AUDIO";
  if (idLower.includes("reason") || idLower.includes("/o1") || idLower.includes("/o3") || idLower.includes("/o4") || idLower.includes("r1") || idLower.includes("thinking")) return "REASONING";
  const inMods = m.architecture?.input_modalities || [];
  if (inMods.includes("image") || inMods.includes("audio") || inMods.includes("video") || text.includes("multimodal") || text.includes("vision")) return "MULTIMODAL";
  if (idLower.includes("llama") || idLower.includes("qwen") || idLower.includes("mistral") || idLower.includes("gemma") || idLower.includes("deepseek")) return "OPEN_SOURCE";
  return "LLM";
}

function inferProvider(id: string): string {
  const prefix = id.split("/")[0]?.toLowerCase() || "unknown";
  const map: Record<string, string> = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    google: "Google",
    "meta-llama": "Meta",
    deepseek: "DeepSeek",
    mistralai: "Mistral AI",
    qwen: "Qwen / Alibaba",
    cohere: "Cohere",
    x: "xAI",
    "x-ai": "xAI",
    nvidia: "NVIDIA",
    microsoft: "Microsoft",
    amazon: "Amazon",
    perplexity: "Perplexity",
    allenai: "AllenAI",
    huggingface: "Hugging Face",
  };
  return map[prefix] || prefix.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function parsePerMillionPrice(raw: string | undefined): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Number((n * 1_000_000).toFixed(4));
}

export async function fetchOpenRouterModelsAdapter(baseUrl?: string): Promise<AdapterResult> {
  const endpoint = sanitizeExternalUrl(baseUrl || "https://openrouter.ai/api/v1/models", {
    blockPrivateHosts: true,
  });
  if (!endpoint) throw new Error("Invalid OpenRouter catalog URL");

  const res = await fetch(endpoint, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`OpenRouter catalog API returned HTTP ${res.status}`);

  const payload = (await res.json()) as { data?: OpenRouterModel[] };
  const rawModels = payload.data || [];

  // Sort newest first and cap to 120 recent/notable models to keep DB crisp and fast
  const sorted = [...rawModels].sort((a, b) => (b.created ?? 0) - (a.created ?? 0)).slice(0, 120);

  const models: NormalizedAIModelInput[] = sorted.map((m) => {
    const inputPrice = parsePerMillionPrice(m.pricing?.prompt);
    const outputPrice = parsePerMillionPrice(m.pricing?.completion);
    const isFree = m.id.endsWith(":free") || (inputPrice === 0 && outputPrice === 0);
    const idLower = m.id.toLowerCase();
    const isOpenSource =
      idLower.includes("llama") ||
      idLower.includes("qwen") ||
      idLower.includes("mistral") ||
      idLower.includes("gemma") ||
      idLower.includes("deepseek") ||
      idLower.includes("olmo") ||
      idLower.includes("phi-");

    const mods = new Set<string>(["text"]);
    for (const im of m.architecture?.input_modalities || []) mods.add(im);
    for (const om of m.architecture?.output_modalities || []) mods.add(om);

    const caps: string[] = [];
    const cat = classifyModel(m);
    if (cat === "CODING") caps.push("Code Generation");
    if (cat === "REASONING") caps.push("Multi-step Reasoning");
    if (mods.has("image")) caps.push("Vision / Image");
    if (mods.has("audio")) caps.push("Audio");
    if (mods.has("video")) caps.push("Video");
    if ((m.context_length ?? 0) >= 100_000) caps.push("Long Context");
    if (isFree) caps.push("Free Endpoint");

    return {
      externalId: `openrouter:${m.id}`,
      name: truncate(m.name || m.id, 140),
      provider: inferProvider(m.id),
      category: cat,
      version: m.id.split("/")[1] || m.id,
      description: m.description ? truncate(m.description, 600) : null,
      contextWindow: m.context_length && m.context_length > 0 ? m.context_length : null,
      inputPricePerM: inputPrice,
      outputPricePerM: outputPrice,
      hasFreeTier: isFree,
      apiAvailable: true,
      isOpenSource,
      license: isOpenSource ? "Open-weight (check model card)" : "Proprietary",
      modalities: Array.from(mods),
      capabilities: caps,
      pricingVerified: inputPrice !== null || outputPrice !== null,
      docsUrl: `https://openrouter.ai/${m.id}`,
      announcementUrl: `https://openrouter.ai/models`,
      sourceName: "OpenRouter Public Catalog",
      releasedAt: m.created ? new Date(m.created * 1000) : null,
    };
  });

  return { fetched: models.length, models };
}

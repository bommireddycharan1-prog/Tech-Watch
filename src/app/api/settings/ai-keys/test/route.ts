import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { decryptApiKey } from "@/lib/ai/crypto";
import { ROUTING_PROVIDER_KEY, SUPPORTED_PROVIDERS } from "@/lib/ai/pool";
import { jsonError, verifyOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const testSchema = z.object({
  id: z.string().min(1),
});

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { error } = await requireAdmin();
  if (error) return error;

  const parsed = testSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Key id required", 400);

  const row = await prisma.aIKeyConfig.findUnique({ where: { id: parsed.data.id } });
  if (!row || row.provider === ROUTING_PROVIDER_KEY) {
    return jsonError("API key not found", 404);
  }

  const def = SUPPORTED_PROVIDERS.find((p) => p.id === row.provider);
  if (!def) return jsonError("Unsupported provider", 400);

  let apiKey = "";
  try {
    apiKey = decryptApiKey(row.apiKeyEnc);
  } catch {
    return NextResponse.json({ ok: false, message: "Could not decrypt stored key" }, { status: 500 });
  }

  const model = row.model || def.defaultModel;
  const started = Date.now();

  try {
    if (row.provider === "gemini") {
      const isLiveOnly = /-live\b|live-/i.test(model);
      if (isLiveOnly) {
        // Verify key + check whether the Live model is listed for this key
        const listRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(20_000) }
        );
        const latencyMs = Date.now() - started;
        if (!listRes.ok) {
          const errText = await listRes.text().catch(() => "");
          const msg = `Gemini key error HTTP ${listRes.status}: ${errText.slice(0, 120)}`;
          await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastError: msg } }).catch(() => {});
          return NextResponse.json({ ok: false, provider: row.provider, model, latencyMs, message: msg });
        }
        const listJson = (await listRes.json()) as {
          models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        };
        const found = listJson.models?.find((m) => m.name?.endsWith(`/${model}`) || m.name === model);
        await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastUsedAt: new Date(), lastError: null } }).catch(() => {});
        return NextResponse.json({
          ok: true,
          provider: row.provider,
          model,
          latencyMs,
          message: found
            ? `Key valid & ${model} is available (${latencyMs}ms)`
            : `Key valid (${latencyMs}ms). Note: ${model} requires WebSocket Live API access on a paid tier.`,
        });
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "Reply with OK only." }] }],
            generationConfig: { maxOutputTokens: 16, temperature: 0 },
          }),
          signal: AbortSignal.timeout(30_000),
        }
      );
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        const msg = `Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 140)}`;
        await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastError: msg } }).catch(() => {});
        return NextResponse.json({ ok: false, provider: row.provider, model, latencyMs, message: msg });
      }
      await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastUsedAt: new Date(), lastError: null } }).catch(() => {});
      return NextResponse.json({
        ok: true,
        provider: row.provider,
        model,
        latencyMs,
        message: `Connected to ${model} (${latencyMs}ms)`,
      });
    }

    let base = (row.baseUrl || def.defaultBaseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
    if (row.provider === "cloudflare" && row.accountId) {
      base = base.replace("{accountId}", encodeURIComponent(row.accountId.trim()));
    }

    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 12,
        messages: [{ role: "user", content: "Reply with OK only." }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const msg = `${row.provider.toUpperCase()} HTTP ${res.status}: ${errText.slice(0, 140)}`;
      await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastError: msg } }).catch(() => {});
      return NextResponse.json({ ok: false, provider: row.provider, model, latencyMs, message: msg });
    }
    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{
        message?: {
          content?: string | Array<{ type?: string; text?: string }> | null;
          reasoning_content?: string | null;
        };
      }>;
    };
    const msgObj = data.choices?.[0]?.message;
    const rawText = Array.isArray(msgObj?.content)
      ? msgObj.content.map((p) => (typeof p?.text === "string" ? p.text : "")).join("").trim()
      : typeof msgObj?.content === "string"
        ? msgObj.content.trim()
        : "";
    const hasAnyText = Boolean(rawText || msgObj?.reasoning_content?.trim());

    await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastUsedAt: new Date(), lastError: null } }).catch(() => {});
    return NextResponse.json({
      ok: true,
      provider: row.provider,
      model,
      latencyMs,
      message: hasAnyText
        ? `Connected to ${model} (${latencyMs}ms)`
        : `Connected (${latencyMs}ms), but ${model} returned empty content (try max_tokens or another model).`,
    });
  } catch (err) {
    const latencyMs = Date.now() - started;
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError" || /timeout|abort/i.test(err.message));
    const msg = isTimeout
      ? `${row.provider.toUpperCase()} (${model}) timed out after 60s`
      : err instanceof Error
        ? err.message.slice(0, 160)
        : "Connection test failed";
    await prisma.aIKeyConfig.update({ where: { id: row.id }, data: { lastError: msg } }).catch(() => {});
    return NextResponse.json({ ok: false, provider: row.provider, model, latencyMs, message: msg });
  }
}

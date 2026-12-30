import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { encryptApiKey, maskApiKey } from "@/lib/ai/crypto";
import { SUPPORTED_PROVIDERS } from "@/lib/ai/pool";
import { jsonError, verifyOrigin } from "@/lib/security";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const createKeySchema = z.object({
  provider: z.enum(["openai", "gemini", "nvidia", "cloudflare", "groq"]),
  label: z.string().trim().min(2).max(80),
  apiKey: z.string().trim().min(8).max(500),
  model: z.string().trim().max(120).optional().nullable(),
  baseUrl: z.string().trim().max(300).optional().nullable(),
  accountId: z.string().trim().max(120).optional().nullable(),
  isPrimary: z.boolean().optional(),
  priority: z.coerce.number().int().min(1).max(99).optional(),
});

const patchKeySchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  isPrimary: z.boolean().optional(),
  priority: z.coerce.number().int().min(1).max(99).optional(),
  model: z.string().trim().max(120).optional().nullable(),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const keys = await prisma.aIKeyConfig.findMany({
    orderBy: [{ isPrimary: "desc" }, { priority: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      provider: true,
      label: true,
      keyMask: true,
      model: true,
      baseUrl: true,
      accountId: true,
      isActive: true,
      isPrimary: true,
      priority: true,
      lastError: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    providers: SUPPORTED_PROVIDERS,
    keys,
    envFallback: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
    },
  });
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAdmin();
  if (error) return error;

  const parsed = createKeySchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Invalid API key details", 400, parsed.error.flatten().fieldErrors);
  }

  const d = parsed.data;
  const def = SUPPORTED_PROVIDERS.find((p) => p.id === d.provider)!;
  if (def.needsAccountId && !d.accountId?.trim()) {
    return jsonError("Cloudflare Workers AI requires an Account ID.", 400);
  }

  if (d.isPrimary) {
    await prisma.aIKeyConfig.updateMany({
      where: { isPrimary: true },
      data: { isPrimary: false },
    });
  }

  const saved = await prisma.aIKeyConfig.create({
    data: {
      provider: d.provider,
      label: d.label,
      apiKeyEnc: encryptApiKey(d.apiKey),
      keyMask: maskApiKey(d.apiKey),
      model: d.model?.trim() || def.defaultModel,
      baseUrl: d.baseUrl?.trim() || def.defaultBaseUrl,
      accountId: d.accountId?.trim() || null,
      isActive: true,
      isPrimary: Boolean(d.isPrimary),
      priority: d.priority ?? 10,
    },
    select: {
      id: true,
      provider: true,
      label: true,
      keyMask: true,
      model: true,
      accountId: true,
      isActive: true,
      isPrimary: true,
      priority: true,
      createdAt: true,
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: "AI_KEY_ADDED",
    resource: "AIKeyConfig",
    resourceId: saved.id,
    details: { provider: saved.provider, label: saved.label },
  });

  return NextResponse.json(saved, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAdmin();
  if (error) return error;

  const parsed = patchKeySchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Invalid update payload", 400);

  const d = parsed.data;
  if (d.isPrimary) {
    await prisma.aIKeyConfig.updateMany({
      where: { isPrimary: true },
      data: { isPrimary: false },
    });
  }

  const updated = await prisma.aIKeyConfig.update({
    where: { id: d.id },
    data: {
      ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
      ...(d.isPrimary !== undefined ? { isPrimary: d.isPrimary } : {}),
      ...(d.priority !== undefined ? { priority: d.priority } : {}),
      ...(d.model !== undefined ? { model: d.model } : {}),
    },
    select: {
      id: true,
      provider: true,
      label: true,
      keyMask: true,
      model: true,
      isActive: true,
      isPrimary: true,
      priority: true,
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: "AI_KEY_UPDATED",
    resource: "AIKeyConfig",
    resourceId: updated.id,
    details: { isActive: updated.isActive, isPrimary: updated.isPrimary },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return jsonError("Key id required", 400);

  await prisma.aIKeyConfig.delete({ where: { id } });
  await writeAuditLog({
    userId: user.id,
    action: "AI_KEY_DELETED",
    resource: "AIKeyConfig",
    resourceId: id,
  });

  return NextResponse.json({ ok: true });
}

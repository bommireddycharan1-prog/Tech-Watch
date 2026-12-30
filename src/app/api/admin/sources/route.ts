import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { sourceCreateSchema, sourceUpdateSchema } from "@/lib/validators";
import { jsonError, sanitizeExternalUrl, verifyOrigin } from "@/lib/security";
import { slugify } from "@/lib/utils";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const [sources, categories] = await Promise.all([
    prisma.source.findMany({
      orderBy: [{ type: "asc" }, { name: "asc" }],
      include: { category: { select: { id: true, name: true, slug: true } } },
    }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  return NextResponse.json({ items: sources, categories });
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user: admin, error } = await requireAdmin();
  if (error) return error;

  const parsed = sourceCreateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Validation failed", 400, parsed.error.flatten().fieldErrors);
  }

  const safeUrl = sanitizeExternalUrl(parsed.data.url, { blockPrivateHosts: true });
  if (!safeUrl) {
    return jsonError("Source URL must be a valid public HTTP/HTTPS URL.", 400);
  }

  const d = parsed.data;
  const created = await prisma.source.create({
    data: {
      slug: `${slugify(d.name)}-${Date.now().toString(36).slice(-4)}`,
      name: d.name,
      type: d.type,
      url: safeUrl,
      categoryId: d.categoryId || null,
      enabled: d.enabled,
      frequencyMinutes: d.frequencyMinutes,
      rateLimitNote: d.rateLimitNote ?? null,
      isOfficial: d.isOfficial,
    },
  });

  await writeAuditLog({
    userId: admin.id,
    action: "ADMIN_CREATE_SOURCE",
    resource: "Source",
    resourceId: created.id,
    details: { name: created.name, type: created.type },
  });

  return NextResponse.json(created, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user: admin, error } = await requireAdmin();
  if (error) return error;

  const body = (await req.json()) as { id?: string } & Record<string, unknown>;
  if (!body.id) return jsonError("Source id required", 400);

  const parsed = sourceUpdateSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid source update", 400);

  if (parsed.data.url && !sanitizeExternalUrl(parsed.data.url, { blockPrivateHosts: true })) {
    return jsonError("URL must be a valid public HTTP/HTTPS URL", 400);
  }

  const updated = await prisma.source.update({
    where: { id: body.id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.url !== undefined ? { url: parsed.data.url } : {}),
      ...(parsed.data.categoryId !== undefined ? { categoryId: parsed.data.categoryId } : {}),
      ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
      ...(parsed.data.frequencyMinutes !== undefined ? { frequencyMinutes: parsed.data.frequencyMinutes } : {}),
      ...(parsed.data.rateLimitNote !== undefined ? { rateLimitNote: parsed.data.rateLimitNote } : {}),
    },
  });

  await writeAuditLog({
    userId: admin.id,
    action: "ADMIN_UPDATE_SOURCE",
    resource: "Source",
    resourceId: updated.id,
    details: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user: admin, error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return jsonError("Source id required", 400);

  await prisma.source.delete({ where: { id } });
  await writeAuditLog({
    userId: admin.id,
    action: "ADMIN_DELETE_SOURCE",
    resource: "Source",
    resourceId: id,
  });

  return NextResponse.json({ ok: true });
}

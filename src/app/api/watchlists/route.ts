import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { watchlistCreateSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const items = await prisma.watchlistItem.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  const companySlugs = items.filter((i) => i.entityType === "COMPANY").map((i) => i.entityId);
  const followingFeed =
    companySlugs.length > 0
      ? await prisma.article.findMany({
          where: {
            isDuplicateOf: null,
            company: { slug: { in: companySlugs } },
          },
          orderBy: { publishedAt: "desc" },
          take: 20,
          include: {
            company: { select: { slug: true, name: true } },
            category: { select: { name: true, color: true } },
          },
        })
      : [];

  return NextResponse.json({ items, followingFeed });
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const parsed = watchlistCreateSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Invalid watchlist item", 400);

  const item = await prisma.watchlistItem.upsert({
    where: {
      userId_entityType_entityId: {
        userId: user.id,
        entityType: parsed.data.entityType,
        entityId: parsed.data.entityId,
      },
    },
    update: { label: parsed.data.label },
    create: {
      userId: user.id,
      entityType: parsed.data.entityType,
      entityId: parsed.data.entityId,
      label: parsed.data.label,
    },
  });

  return NextResponse.json(item, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return jsonError("Missing id", 400);

  await prisma.watchlistItem.deleteMany({ where: { id, userId: user.id } });
  return NextResponse.json({ ok: true });
}

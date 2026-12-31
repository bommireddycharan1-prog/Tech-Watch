import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { bookmarkCreateSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";
import { deleteArticleIfUnsavedAndExpired } from "@/lib/retention";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const [bookmarks, history] = await Promise.all([
    prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.readingHistory.findMany({
      where: { userId: user.id },
      orderBy: { readAt: "desc" },
      take: 30,
      include: {
        article: {
          select: { id: true, title: true, sourceName: true, canonicalUrl: true, publishedAt: true },
        },
      },
    }),
  ]);

  return NextResponse.json({ items: bookmarks, history });
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const parsed = bookmarkCreateSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError("Invalid bookmark payload", 400);

  const d = parsed.data;
  const saved = await prisma.bookmark.upsert({
    where: {
      userId_entityType_entityId: {
        userId: user.id,
        entityType: d.entityType,
        entityId: d.entityId,
      },
    },
    update: { notes: d.notes ?? undefined },
    create: {
      userId: user.id,
      entityType: d.entityType,
      entityId: d.entityId,
      title: d.title,
      url: d.url ?? null,
      sourceName: d.sourceName ?? null,
      notes: d.notes ?? null,
    },
  });

  return NextResponse.json(saved, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const entityId = searchParams.get("entityId");
  const entityType = searchParams.get("entityType");

  const removedArticleIds: string[] = [];

  if (id) {
    const existing = await prisma.bookmark.findFirst({
      where: { id, userId: user.id },
      select: { entityType: true, entityId: true },
    });
    await prisma.bookmark.deleteMany({ where: { id, userId: user.id } });
    if (existing?.entityType === "ARTICLE") {
      removedArticleIds.push(existing.entityId);
    }
  } else if (entityId && entityType) {
    await prisma.bookmark.deleteMany({ where: { entityId, entityType, userId: user.id } });
    if (entityType === "ARTICLE") {
      removedArticleIds.push(entityId);
    }
  } else {
    return jsonError("Provide id or entityType+entityId", 400);
  }

  // If no other user saved the article and it's older than 48h, delete it permanently from DB
  for (const artId of removedArticleIds) {
    await deleteArticleIfUnsavedAndExpired(artId, 48).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}

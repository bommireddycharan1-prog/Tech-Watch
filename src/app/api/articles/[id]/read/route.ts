import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, verifyOrigin } from "@/lib/security";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ tracked: false });

  const { id } = await params;
  const article = await prisma.article.findUnique({ where: { id }, select: { id: true } });
  if (!article) return jsonError("Article not found", 404);

  await prisma.readingHistory.upsert({
    where: { userId_articleId: { userId: user.id, articleId: id } },
    update: { readAt: new Date() },
    create: { userId: user.id, articleId: id },
  });

  return NextResponse.json({ tracked: true });
}

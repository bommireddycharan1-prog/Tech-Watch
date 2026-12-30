import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { safeJsonParse } from "@/lib/utils";
import { jsonError, verifyOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const sessions = await prisma.researchSession.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 30,
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
  });

  return NextResponse.json({
    items: sessions.map((s) => ({
      ...s,
      messages: s.messages.map((m) => ({
        ...m,
        citations: safeJsonParse(m.citationsJson, []),
      })),
    })),
  });
}

export async function DELETE(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return jsonError("Session id required", 400);

  await prisma.researchSession.deleteMany({ where: { id, userId: user.id } });
  return NextResponse.json({ ok: true });
}

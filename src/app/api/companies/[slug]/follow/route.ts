import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { jsonError, verifyOrigin } from "@/lib/security";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const { slug } = await params;
  const company = await prisma.company.findUnique({ where: { slug } });
  if (!company) return jsonError("Company not found", 404);

  const existing = await prisma.watchlistItem.findUnique({
    where: {
      userId_entityType_entityId: {
        userId: user.id,
        entityType: "COMPANY",
        entityId: company.slug,
      },
    },
  });

  if (existing) {
    await prisma.watchlistItem.delete({ where: { id: existing.id } });
    return NextResponse.json({ following: false });
  }

  await prisma.watchlistItem.create({
    data: {
      userId: user.id,
      entityType: "COMPANY",
      entityId: company.slug,
      label: company.name,
    },
  });

  return NextResponse.json({ following: true });
}

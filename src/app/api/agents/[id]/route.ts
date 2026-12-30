import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { researchTaskUpdateSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const existing = await prisma.researchTask.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) return jsonError("Research task not found", 404);

  const parsed = researchTaskUpdateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Validation failed", 400, parsed.error.flatten().fieldErrors);
  }

  const d = parsed.data;
  const updated = await prisma.researchTask.update({
    where: { id: existing.id },
    data: {
      ...(d.title !== undefined ? { title: d.title } : {}),
      ...(d.objective !== undefined ? { objective: d.objective } : {}),
      ...(d.categories !== undefined ? { categoriesJson: JSON.stringify(d.categories) } : {}),
      ...(d.keywords !== undefined ? { keywordsJson: JSON.stringify(d.keywords) } : {}),
      ...(d.frequencyMinutes !== undefined ? { frequencyMinutes: d.frequencyMinutes } : {}),
      ...(d.notifyOnMatch !== undefined ? { notifyOnMatch: d.notifyOnMatch } : {}),
      ...(d.status !== undefined ? { status: d.status } : {}),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const deleted = await prisma.researchTask.deleteMany({
    where: { id, userId: user.id },
  });
  if (deleted.count === 0) return jsonError("Research task not found", 404);
  return NextResponse.json({ ok: true });
}

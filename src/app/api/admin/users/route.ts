import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { userRoleUpdateSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      createdAt: true,
      _count: { select: { bookmarks: true, researchTasks: true, watchlist: true } },
    },
  });

  return NextResponse.json({ items: users });
}

export async function PATCH(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user: admin, error } = await requireAdmin();
  if (error) return error;

  const body = (await req.json()) as { id?: string; role?: string; isActive?: boolean };
  if (!body.id) return jsonError("User id required", 400);

  const parsed = userRoleUpdateSchema.safeParse({ role: body.role, isActive: body.isActive });
  if (!parsed.success) return jsonError("Invalid update payload", 400);

  const updated = await prisma.user.update({
    where: { id: body.id },
    data: {
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    },
    select: { id: true, email: true, name: true, role: true, isActive: true },
  });

  await writeAuditLog({
    userId: admin.id,
    action: "ADMIN_UPDATE_USER",
    resource: "User",
    resourceId: updated.id,
    details: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(updated);
}

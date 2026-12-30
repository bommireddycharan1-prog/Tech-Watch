import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, requireAuth, verifyPassword } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const parsed = changePasswordSchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError("Password requirements not met", 400, parsed.error.flatten().fieldErrors);
    }

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) return jsonError("User not found", 404);

    const valid = await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash);
    if (!valid) return jsonError("Current password is incorrect", 400);

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

    await writeAuditLog({
      userId: user.id,
      action: "PASSWORD_CHANGED",
      resource: "User",
      resourceId: user.id,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return jsonError("Failed to change password", 500);
  }
}

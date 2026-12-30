import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { resetConfirmSchema } from "@/lib/validators";
import { getClientIp, jsonError, verifyOrigin } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyAndConsumeEmailOtp } from "@/lib/email/otp";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const ip = getClientIp(req);
  if (!checkRateLimit(`reset-confirm:${ip}`, 15, 60_000).allowed) {
    return jsonError("Too many attempts. Please wait a minute.", 429);
  }

  try {
    const parsed = resetConfirmSchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError("Enter a valid email, 6-digit OTP, and password meeting requirements.", 400);
    }

    const otpCheck = await verifyAndConsumeEmailOtp({
      email: parsed.data.email,
      purpose: "RESET_PASSWORD",
      otp: parsed.data.otp,
    });

    if (!otpCheck.valid) {
      return jsonError(otpCheck.reason, 400);
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: otpCheck.userId },
        data: { passwordHash, emailVerified: new Date() },
      }),
      prisma.session.deleteMany({ where: { userId: otpCheck.userId } }),
    ]);

    await writeAuditLog({
      userId: otpCheck.userId,
      action: "PASSWORD_RESET_COMPLETED_OTP",
      resource: "User",
      resourceId: otpCheck.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ message: "Password updated successfully. Please sign in." });
  } catch {
    return jsonError("Failed to reset password", 500);
  }
}

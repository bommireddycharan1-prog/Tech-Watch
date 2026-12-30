import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, setSessionCookie } from "@/lib/auth";
import { verifyEmailOtpSchema } from "@/lib/validators";
import { getClientIp, jsonError, verifyOrigin } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyAndConsumeEmailOtp } from "@/lib/email/otp";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid request origin", 403);

  const ip = getClientIp(req);
  if (!checkRateLimit(`verify-otp:${ip}`, 20, 60_000).allowed) {
    return jsonError("Too many verification attempts. Please wait a minute.", 429);
  }

  try {
    const parsed = verifyEmailOtpSchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError("Please enter your email and a valid 6-digit OTP.", 400);
    }

    const result = await verifyAndConsumeEmailOtp({
      email: parsed.data.email,
      purpose: "VERIFY_EMAIL",
      otp: parsed.data.otp,
    });

    if (!result.valid) {
      return jsonError(result.reason, 400);
    }

    const user = await prisma.user.update({
      where: { id: result.userId },
      data: { emailVerified: new Date() },
      select: { id: true, email: true, name: true, role: true, avatarUrl: true, isActive: true },
    });

    if (!user.isActive) {
      return jsonError("Account is inactive.", 403);
    }

    const { token, expiresAt } = await createSession(user.id, {
      userAgent: req.headers.get("user-agent"),
      ipAddress: ip,
    });
    await setSessionCookie(token, expiresAt);

    await writeAuditLog({
      userId: user.id,
      action: "EMAIL_VERIFIED_OTP",
      resource: "User",
      resourceId: user.id,
      ipAddress: ip,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch {
    return jsonError("Verification failed", 500);
  }
}

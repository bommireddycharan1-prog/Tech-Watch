import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { registerSchema } from "@/lib/validators";
import { getClientIp, jsonError, verifyOrigin } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import { issueEmailOtp, OTP_EXPIRY_MINUTES } from "@/lib/email/otp";
import { sendAccountVerificationOtpEmail } from "@/lib/email/resend";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid request origin", 403);

  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
  if (!rl.allowed) return jsonError("Too many registration attempts. Try again shortly.", 429);

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Validation failed", 400, parsed.error.flatten().fieldErrors);
    }

    const { name, email, password } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (!existing.emailVerified && existing.isActive) {
        // Re-issue OTP for unverified account retry
        const { otp } = await issueEmailOtp({
          userId: existing.id,
          email: existing.email,
          purpose: "VERIFY_EMAIL",
        });
        const mail = await sendAccountVerificationOtpEmail(
          existing.email,
          existing.name,
          otp,
          OTP_EXPIRY_MINUTES
        );
        return NextResponse.json({
          requiresVerification: true,
          email: existing.email,
          emailSent: mail.sent,
          message: mail.sent
            ? "Account pending verification. A new 6-digit OTP has been sent to your email."
            : "Account pending verification. Add RESEND_API_KEY in .env to deliver emails.",
          ...(!mail.sent && process.env.NODE_ENV !== "production" ? { devOtp: otp } : {}),
        });
      }
      return jsonError("An account with this email already exists.", 409);
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "USER",
        emailVerified: null,
        preferences: { create: { theme: "dark" } },
      },
      select: { id: true, email: true, name: true, role: true },
    });

    const { otp } = await issueEmailOtp({
      userId: user.id,
      email: user.email,
      purpose: "VERIFY_EMAIL",
    });
    const mail = await sendAccountVerificationOtpEmail(
      user.email,
      user.name,
      otp,
      OTP_EXPIRY_MINUTES
    );

    await writeAuditLog({
      userId: user.id,
      action: "USER_REGISTER_OTP_SENT",
      resource: "User",
      resourceId: user.id,
      details: { emailSent: mail.sent },
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        requiresVerification: true,
        email: user.email,
        emailSent: mail.sent,
        message: mail.sent
          ? `We sent a 6-digit verification code to ${user.email}.`
          : "Account created. Add RESEND_API_KEY to .env to send live verification emails.",
        ...(!mail.sent && process.env.NODE_ENV !== "production" ? { devOtp: otp } : {}),
      },
      { status: 201 }
    );
  } catch {
    return jsonError("Registration failed", 500);
  }
}

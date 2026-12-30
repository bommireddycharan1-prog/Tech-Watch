import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resetRequestSchema } from "@/lib/validators";
import { getClientIp, jsonError, verifyOrigin } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import { issueEmailOtp, OTP_EXPIRY_MINUTES } from "@/lib/email/otp";
import { sendPasswordResetOtpEmail } from "@/lib/email/resend";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const ip = getClientIp(req);
  if (!checkRateLimit(`reset-req:${ip}`, 10, 60_000).allowed) {
    return jsonError("Too many requests. Please wait.", 429);
  }

  try {
    const parsed = resetRequestSchema.safeParse(await req.json());
    if (!parsed.success) return jsonError("Valid email is required", 400);

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    let devOtp: string | undefined;
    let emailSent = false;

    if (user && user.isActive) {
      const { otp } = await issueEmailOtp({
        userId: user.id,
        email: user.email,
        purpose: "RESET_PASSWORD",
      });

      const mail = await sendPasswordResetOtpEmail(
        user.email,
        user.name,
        otp,
        OTP_EXPIRY_MINUTES
      );
      emailSent = mail.sent;

      await writeAuditLog({
        userId: user.id,
        action: "PASSWORD_RESET_OTP_SENT",
        resource: "User",
        resourceId: user.id,
        details: { emailSent: mail.sent },
        ipAddress: ip,
      });

      // Only expose devOtp in non-production when RESEND_API_KEY is not yet configured
      if (!mail.sent && process.env.NODE_ENV !== "production") {
        devOtp = otp;
      }
    }

    return NextResponse.json({
      emailSent,
      message: "If an account exists for that email, a 6-digit password reset OTP has been sent.",
      ...(devOtp
        ? {
            devOtp,
            note: "RESEND_API_KEY is not configured; OTP returned in development mode only.",
          }
        : {}),
    });
  } catch {
    return jsonError("Failed to process password reset request", 500);
  }
}

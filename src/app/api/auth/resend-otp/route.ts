import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resendOtpSchema } from "@/lib/validators";
import { getClientIp, jsonError, verifyOrigin } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { issueEmailOtp, OTP_EXPIRY_MINUTES } from "@/lib/email/otp";
import {
  sendAccountVerificationOtpEmail,
  sendPasswordResetOtpEmail,
} from "@/lib/email/resend";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid request origin", 403);

  const ip = getClientIp(req);
  if (!checkRateLimit(`resend-otp:${ip}`, 8, 60_000).allowed) {
    return jsonError("Please wait before requesting another OTP code.", 429);
  }

  try {
    const parsed = resendOtpSchema.safeParse(await req.json());
    if (!parsed.success) return jsonError("Invalid request payload.", 400);

    const { email, purpose } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    let devOtp: string | undefined;
    let emailSent = false;

    if (user && user.isActive) {
      if (purpose === "VERIFY_EMAIL" && user.emailVerified) {
        return NextResponse.json({
          message: "This email is already verified. You can sign in now.",
          alreadyVerified: true,
        });
      }

      const { otp } = await issueEmailOtp({
        userId: user.id,
        email: user.email,
        purpose,
      });

      const mail =
        purpose === "VERIFY_EMAIL"
          ? await sendAccountVerificationOtpEmail(user.email, user.name, otp, OTP_EXPIRY_MINUTES)
          : await sendPasswordResetOtpEmail(user.email, user.name, otp, OTP_EXPIRY_MINUTES);

      emailSent = mail.sent;
      if (!mail.sent && process.env.NODE_ENV !== "production") {
        devOtp = otp;
      }
    }

    return NextResponse.json({
      emailSent,
      message: "If an eligible account exists for that email, a new 6-digit OTP has been sent.",
      ...(devOtp ? { devOtp, note: "RESEND_API_KEY is not configured; OTP returned in dev mode only." } : {}),
    });
  } catch {
    return jsonError("Failed to resend OTP", 500);
  }
}

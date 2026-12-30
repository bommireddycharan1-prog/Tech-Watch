import crypto from "crypto";
import { prisma } from "../db";
import { sha256 } from "../utils";
import type { AllowedEmailPurpose } from "./resend";

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;

export function generateSixDigitOtp(): string {
  return crypto.randomInt(100_000, 1_000_000).toString();
}

export function hashOtp(email: string, purpose: AllowedEmailPurpose, otp: string): string {
  return sha256(`${email.trim().toLowerCase()}:${purpose}:${otp.trim()}`);
}

export async function issueEmailOtp(params: {
  userId: string;
  email: string;
  purpose: AllowedEmailPurpose;
}): Promise<{ otp: string; expiresAt: Date }> {
  const email = params.email.trim().toLowerCase();
  const otp = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60_000);

  // Invalidate any previous unused OTPs for this email + purpose
  await prisma.emailOtp.updateMany({
    where: {
      email,
      purpose: params.purpose,
      usedAt: null,
    },
    data: { usedAt: new Date() },
  });

  await prisma.emailOtp.create({
    data: {
      userId: params.userId,
      email,
      purpose: params.purpose,
      codeHash: hashOtp(email, params.purpose, otp),
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt,
    },
  });

  return { otp, expiresAt };
}

export async function verifyAndConsumeEmailOtp(params: {
  email: string;
  purpose: AllowedEmailPurpose;
  otp: string;
}): Promise<
  | { valid: true; userId: string }
  | { valid: false; reason: string }
> {
  const email = params.email.trim().toLowerCase();
  const code = params.otp.trim();

  if (!/^\d{6}$/.test(code)) {
    return { valid: false, reason: "Please enter a valid 6-digit OTP code." };
  }

  const record = await prisma.emailOtp.findFirst({
    where: {
      email,
      purpose: params.purpose,
      usedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return { valid: false, reason: "No active OTP found. Please request a new code." };
  }

  if (record.expiresAt < new Date()) {
    await prisma.emailOtp.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    return { valid: false, reason: "This OTP has expired. Please request a new code." };
  }

  if (record.attempts >= record.maxAttempts) {
    await prisma.emailOtp.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    return { valid: false, reason: "Too many incorrect attempts. Please request a new code." };
  }

  const expectedHash = hashOtp(email, params.purpose, code);
  const a = Buffer.from(record.codeHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  const match = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!match) {
    const nextAttempts = record.attempts + 1;
    await prisma.emailOtp.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= record.maxAttempts ? { usedAt: new Date() } : {}),
      },
    });
    const remaining = Math.max(0, record.maxAttempts - nextAttempts);
    return {
      valid: false,
      reason:
        remaining > 0
          ? `Incorrect OTP code. ${remaining} attempt(s) remaining.`
          : "Too many incorrect attempts. Please request a new code.",
    };
  }

  await prisma.emailOtp.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  });

  return { valid: true, userId: record.userId };
}

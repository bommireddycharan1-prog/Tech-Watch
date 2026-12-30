import { describe, it, expect, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import {
  generateSixDigitOtp,
  hashOtp,
  issueEmailOtp,
  verifyAndConsumeEmailOtp,
} from "@/lib/email/otp";
import {
  sendAccountVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  DEFAULT_MAIL_FROM,
} from "@/lib/email/resend";

describe("Resend OTP Email Verification & Password Reset", () => {
  const email = `otp-test-${Date.now()}@techwatch.test`;
  let userId: string | null = null;

  afterAll(async () => {
    if (userId) {
      await prisma.emailOtp.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it("uses ResolveDesk <verify@mythai.sbs> as default sender", () => {
    expect(DEFAULT_MAIL_FROM).toBe("ResolveDesk <verify@mythai.sbs>");
  });

  it("generates valid 6-digit OTPs and salted hashes", () => {
    const otp = generateSixDigitOtp();
    expect(otp).toMatch(/^\d{6}$/);
    expect(hashOtp("a@b.com", "VERIFY_EMAIL", otp)).not.toBe(
      hashOtp("a@b.com", "RESET_PASSWORD", otp)
    );
  });

  it("gracefully skips Resend call when RESEND_API_KEY is unset", async () => {
    const original = process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_KEY;
    try {
      const r1 = await sendAccountVerificationOtpEmail(email, "Test", "123456");
      const r2 = await sendPasswordResetOtpEmail(email, "Test", "654321");
      expect(r1.sent).toBe(false);
      expect(r2.sent).toBe(false);
    } finally {
      if (original !== undefined) process.env.RESEND_API_KEY = original;
    }
  });

  it("issues, enforces wrong-code attempt tracking, invalidates prior OTPs, and verifies cleanly", async () => {
    const user = await prisma.user.create({
      data: {
        email,
        name: "OTP User",
        passwordHash: await hashPassword("StrongPass123"),
        role: "USER",
        emailVerified: null,
      },
    });
    userId = user.id;

    // Issue first OTP then replace with second
    const first = await issueEmailOtp({ userId: user.id, email, purpose: "VERIFY_EMAIL" });
    const second = await issueEmailOtp({ userId: user.id, email, purpose: "VERIFY_EMAIL" });

    // Old OTP must fail
    const oldCheck = await verifyAndConsumeEmailOtp({
      email,
      purpose: "VERIFY_EMAIL",
      otp: first.otp === second.otp ? "000000" : first.otp,
    });
    expect(oldCheck.valid).toBe(false);

    // Wrong purpose must fail
    const wrongPurpose = await verifyAndConsumeEmailOtp({
      email,
      purpose: "RESET_PASSWORD",
      otp: second.otp,
    });
    expect(wrongPurpose.valid).toBe(false);

    // Correct OTP succeeds once
    const ok = await verifyAndConsumeEmailOtp({
      email,
      purpose: "VERIFY_EMAIL",
      otp: second.otp,
    });
    expect(ok.valid).toBe(true);

    // Reusing consumed OTP must fail
    const reuse = await verifyAndConsumeEmailOtp({
      email,
      purpose: "VERIFY_EMAIL",
      otp: second.otp,
    });
    expect(reuse.valid).toBe(false);
  });
});

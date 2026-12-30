import { logger } from "../logger";

export const DEFAULT_MAIL_FROM = "ResolveDesk <verify@mythai.sbs>";

export type AllowedEmailPurpose = "VERIFY_EMAIL" | "RESET_PASSWORD";

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
  id?: string;
}

function getResendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const from = process.env.MAIL_FROM?.trim() || DEFAULT_MAIL_FROM;
  const configured = Boolean(apiKey && !apiKey.startsWith("replace-with-"));
  return { apiKey, from, configured };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildOtpEmailHtml(params: {
  name: string;
  otp: string;
  heading: string;
  intro: string;
  expiryMinutes: number;
}): string {
  const safeName = escapeHtml(params.name || "there");
  const safeOtp = escapeHtml(params.otp);
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#070b14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f1f5f9;">
  <div style="max-width:480px;margin:0 auto;background:#0e1627;border:1px solid #1e2a42;border-radius:16px;padding:32px;">
    <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;color:#38bdf8;text-transform:uppercase;margin-bottom:12px;">
      TECH WATCH
    </div>
    <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#f8fafc;">
      ${escapeHtml(params.heading)}
    </h1>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#94a3b8;">
      Hi ${safeName}, ${escapeHtml(params.intro)}
    </p>
    <div style="background:#070b14;border:1px solid #3b82f6;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
      <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#64748b;margin-bottom:6px;">
        One-Time Verification Code
      </div>
      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#f8fafc;">
        ${safeOtp}
      </div>
    </div>
    <p style="margin:0 0 8px;font-size:12px;color:#94a3b8;">
      This code expires in <strong>${params.expiryMinutes} minutes</strong> and can only be used once.
    </p>
    <p style="margin:0;font-size:12px;color:#64748b;">
      If you did not request this code, you can safely ignore this email.
    </p>
  </div>
</body>
</html>`;
}

/**
 * Low-level sender strictly scoped to AllowedEmailPurpose (VERIFY_EMAIL | RESET_PASSWORD).
 * General notifications, alerts, and briefings MUST NOT send email.
 */
async function sendPurposeLockedOtpEmail(params: {
  purpose: AllowedEmailPurpose;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  if (params.purpose !== "VERIFY_EMAIL" && params.purpose !== "RESET_PASSWORD") {
    throw new Error("Resend email is restricted to account verification and password reset OTPs only.");
  }

  const { apiKey, from, configured } = getResendConfig();
  if (!configured) {
    logger.warn("Resend email skipped: RESEND_API_KEY not configured", {
      purpose: params.purpose,
    });
    return { sent: false, reason: "RESEND_API_KEY is not configured" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      logger.warn("Resend API error", {
        purpose: params.purpose,
        status: res.status,
        detail: errBody.slice(0, 180),
      });
      return { sent: false, reason: `Resend API returned HTTP ${res.status}` };
    }

    const data = (await res.json()) as { id?: string };
    logger.info("OTP email sent via Resend", { purpose: params.purpose, id: data.id });
    return { sent: true, id: data.id };
  } catch (err) {
    logger.warn("Resend email request failed", {
      purpose: params.purpose,
      error: err instanceof Error ? err.message : String(err),
    });
    return { sent: false, reason: "Failed to contact Resend API" };
  }
}

export async function sendAccountVerificationOtpEmail(
  to: string,
  name: string,
  otp: string,
  expiryMinutes = 10
): Promise<EmailSendResult> {
  const heading = "Verify your TECH WATCH account";
  const intro =
    "use the 6-digit verification code below to finish creating your TECH WATCH account.";
  return sendPurposeLockedOtpEmail({
    purpose: "VERIFY_EMAIL",
    to,
    subject: `${otp} is your TECH WATCH verification code`,
    html: buildOtpEmailHtml({ name, otp, heading, intro, expiryMinutes }),
    text: `Hi ${name},\n\nYour TECH WATCH account verification code is: ${otp}\n\nThis code expires in ${expiryMinutes} minutes.\nIf you did not create an account, please ignore this email.`,
  });
}

export async function sendPasswordResetOtpEmail(
  to: string,
  name: string,
  otp: string,
  expiryMinutes = 10
): Promise<EmailSendResult> {
  const heading = "Reset your TECH WATCH password";
  const intro =
    "we received a request to reset your password. Enter the 6-digit code below to choose a new password.";
  return sendPurposeLockedOtpEmail({
    purpose: "RESET_PASSWORD",
    to,
    subject: `${otp} is your TECH WATCH password reset code`,
    html: buildOtpEmailHtml({ name, otp, heading, intro, expiryMinutes }),
    text: `Hi ${name},\n\nYour TECH WATCH password reset code is: ${otp}\n\nThis code expires in ${expiryMinutes} minutes.\nIf you did not request a password reset, you can safely ignore this email.`,
  });
}

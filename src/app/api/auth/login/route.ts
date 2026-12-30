import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, setSessionCookie, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { getClientIp, jsonError, verifyOrigin } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid request origin", 403);

  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 25, 60_000);
  if (!rl.allowed) return jsonError("Too many login attempts. Please wait a minute.", 429);

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please enter a valid email and password.", 400);
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      return jsonError("Invalid email or password.", 401);
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await writeAuditLog({
        userId: user.id,
        action: "LOGIN_FAILED",
        resource: "User",
        resourceId: user.id,
        ipAddress: ip,
      });
      return jsonError("Invalid email or password.", 401);
    }

    if (!user.emailVerified) {
      return NextResponse.json(
        {
          error: "Please verify your email address with the 6-digit OTP sent to your inbox before signing in.",
          requiresVerification: true,
          email: user.email,
        },
        { status: 403 }
      );
    }

    const { token, expiresAt } = await createSession(user.id, {
      userAgent: req.headers.get("user-agent"),
      ipAddress: ip,
    });
    await setSessionCookie(token, expiresAt);

    await writeAuditLog({
      userId: user.id,
      action: "LOGIN_SUCCESS",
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
    return jsonError("Login failed", 500);
  }
}

import bcrypt from "bcryptjs";
import crypto from "crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";
import { getSessionSecret } from "./env";
import { sha256 } from "./utils";
import { jsonError } from "./security";

export const SESSION_COOKIE_NAME = "tw_session";
const SESSION_TTL_DAYS = 7;

export type UserRole = "USER" | "ANALYST" | "ADMIN";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl: string | null;
  isActive: boolean;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getSessionSecret());
}

export async function createSession(
  userId: string,
  meta?: { userAgent?: string | null; ipAddress?: string | null }
): Promise<{ token: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      userAgent: meta?.userAgent?.slice(0, 250) ?? null,
      ipAddress: meta?.ipAddress?.slice(0, 64) ?? null,
    },
  });

  // Wrap random session token inside a signed JWT for integrity
  const jwt = await new SignJWT({ sid: rawToken })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(getSecretKey());

  return { token: jwt, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function extractRawSessionToken(jwt: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(jwt, getSecretKey());
    return typeof payload.sid === "string" ? payload.sid : null;
  } catch {
    return null;
  }
}

export async function revokeSessionFromToken(jwt: string | undefined) {
  if (!jwt) return;
  const raw = await extractRawSessionToken(jwt);
  if (!raw) return;
  await prisma.session.deleteMany({ where: { tokenHash: sha256(raw) } });
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const raw = await extractRawSessionToken(token);
    if (!raw) return null;

    const session = await prisma.session.findUnique({
      where: { tokenHash: sha256(raw) },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            avatarUrl: true,
            isActive: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      return null;
    }

    return {
      ...session.user,
      role: session.user.role as UserRole,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<
  { user: SessionUser; error: null } | { user: null; error: Response }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { user: null, error: jsonError("Authentication required", 401) };
  }
  return { user, error: null };
}

export async function requireAdmin(): Promise<
  { user: SessionUser; error: null } | { user: null; error: Response }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { user: null, error: jsonError("Authentication required", 401) };
  }
  if (user.role !== "ADMIN") {
    return { user: null, error: jsonError("Administrator access required", 403) };
  }
  return { user, error: null };
}

export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

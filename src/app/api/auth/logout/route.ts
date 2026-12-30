import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clearSessionCookie, revokeSessionFromToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { verifyOrigin, jsonError } from "@/lib/security";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid request origin", 403);
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  await revokeSessionFromToken(token);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}

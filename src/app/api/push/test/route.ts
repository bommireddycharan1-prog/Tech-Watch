import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { sendPushToUser } from "@/lib/push";
import { jsonError, verifyOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const result = await sendPushToUser(user.id, {
    title: "TECH WATCH — Test Mobile Alert",
    body: "Push notifications are active! You will receive critical CVEs, AI pricing changes, and agent matches here.",
    url: "/notifications",
  });

  if (!result.configured) {
    return jsonError("Web Push VAPID keys are not configured on the server yet.", 503);
  }

  return NextResponse.json(result);
}

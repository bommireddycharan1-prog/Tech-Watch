import * as webpush from "web-push";
import { prisma } from "./db";
import { logger } from "./logger";

let configuredOnce = false;

export function getVapidPublicKey(): string | null {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const priv = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  if (!pub || !priv) return null;
  return pub;
}

export function isWebPushConfigured(): boolean {
  return Boolean(getVapidPublicKey());
}

function ensureVapidConfigured(): boolean {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const priv = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:verify@mythai.sbs";
  if (!pub || !priv) return false;
  if (!configuredOnce) {
    webpush.setVapidDetails(subject, pub, priv);
    configuredOnce = true;
  }
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<{
  sent: number;
  failed: number;
  configured: boolean;
}> {
  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0, configured: false };
  }

  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  if (subs.length === 0) return { sent: 0, failed: 0, configured: true };

  let sent = 0;
  let failed = 0;
  const body = JSON.stringify({
    title: payload.title.slice(0, 120),
    body: payload.body.slice(0, 240),
    url: payload.url || "/notifications",
    tag: payload.tag || `tw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  });

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body
        );
        sent++;
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // Clean up expired / unsubscribed browser endpoint
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        } else {
          logger.warn("Web Push delivery failed", {
            statusCode,
            error: err instanceof Error ? err.message : String(err),
          });
        }
        failed++;
      }
    })
  );

  return { sent, failed, configured: true };
}

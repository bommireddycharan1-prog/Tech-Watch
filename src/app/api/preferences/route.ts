import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { preferencesSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const prefs = await prisma.userPreference.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, theme: "dark" },
  });

  return NextResponse.json({
    ...prefs,
    defaultCategories: safeJsonParse<string[]>(prefs.defaultCategories, []),
  });
}

export async function PATCH(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const parsed = preferencesSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Invalid preferences payload", 400);
  }

  const d = parsed.data;
  const updated = await prisma.userPreference.upsert({
    where: { userId: user.id },
    update: {
      ...(d.theme !== undefined ? { theme: d.theme } : {}),
      ...(d.emailNotifications !== undefined ? { emailNotifications: d.emailNotifications } : {}),
      ...(d.inAppNotifications !== undefined ? { inAppNotifications: d.inAppNotifications } : {}),
      ...(d.briefingFrequency !== undefined ? { briefingFrequency: d.briefingFrequency } : {}),
      ...(d.notifyNewModels !== undefined ? { notifyNewModels: d.notifyNewModels } : {}),
      ...(d.notifyProductLaunch !== undefined ? { notifyProductLaunch: d.notifyProductLaunch } : {}),
      ...(d.notifySecurityAlerts !== undefined ? { notifySecurityAlerts: d.notifySecurityAlerts } : {}),
      ...(d.notifyPriceChanges !== undefined ? { notifyPriceChanges: d.notifyPriceChanges } : {}),
      ...(d.notifyResearchTasks !== undefined ? { notifyResearchTasks: d.notifyResearchTasks } : {}),
      ...(d.defaultCategories !== undefined ? { defaultCategories: JSON.stringify(d.defaultCategories) } : {}),
    },
    create: {
      userId: user.id,
      theme: d.theme || "dark",
    },
  });

  return NextResponse.json({
    ...updated,
    defaultCategories: safeJsonParse<string[]>(updated.defaultCategories, []),
  });
}

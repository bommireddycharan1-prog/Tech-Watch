import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  const [companies, userWatchlist] = await Promise.all([
    prisma.company.findMany({
      where: { isTracked: true },
      orderBy: { name: "asc" },
      include: {
        _count: { select: { articles: true, models: true, products: true } },
      },
    }),
    user
      ? prisma.watchlistItem.findMany({
          where: { userId: user.id, entityType: "COMPANY" },
          select: { entityId: true },
        })
      : Promise.resolve([]),
  ]);

  const followed = new Set(userWatchlist.map((w) => w.entityId));

  return NextResponse.json({
    items: companies.map((c) => ({
      ...c,
      counts: c._count,
      isFollowing: followed.has(c.slug),
    })),
  });
}

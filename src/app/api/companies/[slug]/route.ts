import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError } from "@/lib/security";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const user = await getCurrentUser();

  const company = await prisma.company.findUnique({
    where: { slug },
    include: {
      articles: {
        where: { isDuplicateOf: null },
        orderBy: { publishedAt: "desc" },
        take: 25,
        include: { category: { select: { name: true, color: true, slug: true } } },
      },
      models: { orderBy: { releasedAt: "desc" }, take: 30 },
      products: { orderBy: { launchedAt: "desc" }, take: 20 },
    },
  });

  if (!company) return jsonError("Company not found", 404);

  const isFollowing = user
    ? Boolean(
        await prisma.watchlistItem.findUnique({
          where: {
            userId_entityType_entityId: {
              userId: user.id,
              entityType: "COMPANY",
              entityId: company.slug,
            },
          },
        })
      )
    : false;

  const relationships = await prisma.entityRelationship.findMany({
    where: {
      OR: [
        { sourceType: "COMPANY", sourceId: company.slug },
        { targetType: "COMPANY", targetId: company.slug },
      ],
    },
    take: 40,
  });

  return NextResponse.json({
    ...company,
    isFollowing,
    articles: company.articles.map((a) => ({
      ...a,
      tags: safeJsonParse<string[]>(a.tags, []),
    })),
    models: company.models.map((m) => ({
      ...m,
      modalities: safeJsonParse<string[]>(m.modalities, ["text"]),
    })),
    relationships,
  });
}

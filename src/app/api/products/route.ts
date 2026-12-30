import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { productCreateSchema } from "@/lib/validators";
import { jsonError, verifyOrigin } from "@/lib/security";
import { safeJsonParse, slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const pricing = searchParams.get("pricing")?.trim().toUpperCase() || "";

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { name: { contains: q } },
      { description: { contains: q } },
      { companyName: { contains: q } },
    ];
  }
  if (category) where.category = category;
  if (pricing) where.pricingModel = pricing;

  const [items, categoryGroups] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: { launchedAt: "desc" },
      take: 60,
      include: { company: { select: { slug: true, name: true, logoColor: true } } },
    }),
    prisma.product.groupBy({ by: ["category"], _count: { id: true } }),
  ]);

  return NextResponse.json({
    items: items.map((p) => ({
      ...p,
      features: safeJsonParse<string[]>(p.featuresJson, []),
    })),
    facets: {
      categories: categoryGroups.map((c) => ({ category: c.category, count: c._count.id })),
    },
  });
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { error } = await requireAdmin();
  if (error) return error;

  const parsed = productCreateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Validation failed", 400, parsed.error.flatten().fieldErrors);
  }

  const d = parsed.data;
  const slug = slugify(`${d.companyName}-${d.name}`);
  const created = await prisma.product.create({
    data: {
      slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
      name: d.name,
      description: d.description,
      companyName: d.companyName,
      category: d.category,
      officialUrl: d.officialUrl,
      announcementUrl: d.announcementUrl ?? null,
      pricingInfo: d.pricingInfo ?? null,
      pricingModel: d.pricingModel,
      featuresJson: JSON.stringify(d.features),
      targetAudience: d.targetAudience ?? null,
      sourceName: d.sourceName,
      launchedAt: d.launchedAt ? new Date(d.launchedAt) : new Date(),
    },
  });

  return NextResponse.json(created, { status: 201 });
}

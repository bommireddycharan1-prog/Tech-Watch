import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";
import { jsonError } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const idsParam = searchParams.get("ids") || "";
  const ids = idsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (ids.length === 0) return jsonError("Provide 1 to 5 model IDs via ?ids=", 400);

  const models = await prisma.aIModel.findMany({
    where: { id: { in: ids } },
    include: { company: { select: { slug: true, name: true } } },
  });

  return NextResponse.json({
    models: models.map((m) => ({
      ...m,
      modalities: safeJsonParse<string[]>(m.modalities, ["text"]),
      capabilities: safeJsonParse<string[]>(m.capabilities, []),
      benchmarks: safeJsonParse(m.benchmarksJson, []),
    })),
  });
}

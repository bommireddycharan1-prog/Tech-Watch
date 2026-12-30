import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { researchTaskCreateSchema } from "@/lib/validators";
import { extractKeywordsFromObjective } from "@/lib/pipeline/agent-runner";
import { jsonError, verifyOrigin } from "@/lib/security";
import { safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const tasks = await prisma.researchTask.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      executions: { orderBy: { startedAt: "desc" }, take: 5 },
    },
  });

  return NextResponse.json({
    items: tasks.map((t) => ({
      ...t,
      categories: safeJsonParse<string[]>(t.categoriesJson, []),
      keywords: safeJsonParse<string[]>(t.keywordsJson, []),
      sources: safeJsonParse<string[]>(t.sourcesJson, []),
      executions: t.executions.map((e) => ({
        ...e,
        findings: safeJsonParse(e.findingsJson, []),
      })),
    })),
  });
}

export async function POST(req: Request) {
  if (!verifyOrigin(req)) return jsonError("Invalid origin", 403);
  const { user, error } = await requireAuth();
  if (error) return error;

  const parsed = researchTaskCreateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return jsonError("Validation failed", 400, parsed.error.flatten().fieldErrors);
  }

  const d = parsed.data;
  const keywords =
    d.keywords.length > 0 ? d.keywords : extractKeywordsFromObjective(d.objective);

  const task = await prisma.researchTask.create({
    data: {
      userId: user.id,
      title: d.title,
      objective: d.objective,
      categoriesJson: JSON.stringify(d.categories),
      keywordsJson: JSON.stringify(keywords),
      sourcesJson: JSON.stringify(d.sources),
      frequencyMinutes: d.frequencyMinutes,
      notifyOnMatch: d.notifyOnMatch,
      status: "ACTIVE",
    },
  });

  return NextResponse.json(
    {
      ...task,
      categories: d.categories,
      keywords,
      sources: d.sources,
      executions: [],
    },
    { status: 201 }
  );
}

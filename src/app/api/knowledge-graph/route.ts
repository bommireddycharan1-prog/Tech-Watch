import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const type = searchParams.get("type")?.trim().toUpperCase() || "";

  const edges = await prisma.entityRelationship.findMany({
    take: 120,
    orderBy: { createdAt: "desc" },
  });

  const filteredEdges = edges.filter((e) => {
    if (type && e.sourceType !== type && e.targetType !== type) return false;
    if (q) {
      return (
        e.sourceLabel.toLowerCase().includes(q) ||
        e.targetLabel.toLowerCase().includes(q) ||
        e.relation.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const nodeMap = new Map<string, { id: string; entityId: string; type: string; label: string; degree: number }>();

  for (const e of filteredEdges) {
    const srcKey = `${e.sourceType}:${e.sourceId}`;
    const tgtKey = `${e.targetType}:${e.targetId}`;

    const srcNode = nodeMap.get(srcKey) ?? {
      id: srcKey,
      entityId: e.sourceId,
      type: e.sourceType,
      label: e.sourceLabel,
      degree: 0,
    };
    srcNode.degree++;
    nodeMap.set(srcKey, srcNode);

    const tgtNode = nodeMap.get(tgtKey) ?? {
      id: tgtKey,
      entityId: e.targetId,
      type: e.targetType,
      label: e.targetLabel,
      degree: 0,
    };
    tgtNode.degree++;
    nodeMap.set(tgtKey, tgtNode);
  }

  return NextResponse.json({
    nodes: Array.from(nodeMap.values()).slice(0, 60),
    edges: filteredEdges.slice(0, 100).map((e) => ({
      id: e.id,
      source: `${e.sourceType}:${e.sourceId}`,
      target: `${e.targetType}:${e.targetId}`,
      sourceLabel: e.sourceLabel,
      targetLabel: e.targetLabel,
      relation: e.relation,
      evidenceUrl: e.evidenceUrl,
      evidenceNote: e.evidenceNote,
      confidence: e.confidence,
    })),
  });
}

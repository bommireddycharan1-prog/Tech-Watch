"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Network, Search } from "lucide-react";
import { Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";

interface GraphNode {
  id: string;
  entityId: string;
  type: string;
  label: string;
  degree: number;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  sourceLabel: string;
  targetLabel: string;
  relation: string;
  evidenceUrl: string | null;
  evidenceNote: string | null;
}

const NODE_COLORS: Record<string, string> = {
  COMPANY: "#3b82f6",
  MODEL: "#8b5cf6",
  TECHNOLOGY: "#10b981",
  PRODUCT: "#f59e0b",
  REPOSITORY: "#06b6d4",
};

export default function KnowledgeGraphPage() {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (type) params.set("type", type);
      const res = await fetch(`/api/knowledge-graph?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNodes(data.nodes || []);
        setEdges(data.edges || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, type]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  // Deterministic radial layout grouped by entity type
  const positionedNodes = useMemo(() => {
    const w = 860;
    const h = 500;
    const cx = w / 2;
    const cy = h / 2;
    const companies = nodes.filter((n) => n.type === "COMPANY");
    const techs = nodes.filter((n) => n.type === "TECHNOLOGY");
    const others = nodes.filter((n) => n.type !== "COMPANY" && n.type !== "TECHNOLOGY");

    const map = new Map<string, GraphNode & { x: number; y: number }>();

    const placeRing = (list: GraphNode[], r: number, offsetAngle = 0) => {
      list.forEach((n, i) => {
        const angle = offsetAngle + (2 * Math.PI * i) / Math.max(1, list.length);
        const radius = list.length > 16 ? r + (i % 2 === 0 ? -18 : 18) : r;
        map.set(n.id, { ...n, x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
      });
    };

    placeRing(companies, 95, 0);
    placeRing(techs, 170, 0.35);
    placeRing(others.slice(0, 18), 232, 0.12);

    return map;
  }, [nodes]);

  const activeEdges = useMemo(() => {
    if (!selectedNode) return edges;
    return edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id);
  }, [edges, selectedNode]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Technology Relationship Map"
        title="Evidence-Backed Knowledge Graph"
        description="Interactive map connecting companies, AI models, and emerging technologies. Every edge is grounded in collected catalog metadata or announcements."
      />

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search entities or relations…" className="pl-9" />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All Entity Types</option>
          <option value="COMPANY">Companies</option>
          <option value="MODEL">AI Models</option>
          <option value="TECHNOLOGY">Technologies</option>
        </Select>
        <div className="flex flex-wrap gap-2 text-[11px]">
          {Object.entries(NODE_COLORS).slice(0, 3).map(([k, color]) => (
            <span key={k} className="inline-flex items-center gap-1.5 tw-text-secondary">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} /> {k}
            </span>
          ))}
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-[500px] w-full" />
      ) : nodes.length === 0 ? (
        <EmptyState
          icon={<Network className="w-6 h-6" />}
          title="No verified relationships yet"
          description="Relationships are generated automatically from collected companies, AI models, and announcements during ingestion."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <Card className="xl:col-span-2 p-2 overflow-hidden bg-[#060a12]">
            <svg viewBox="0 0 860 500" className="w-full h-[460px]">
              {/* Edges */}
              {edges.map((e) => {
                const s = positionedNodes.get(e.source);
                const t = positionedNodes.get(e.target);
                if (!s || !t) return null;
                const highlighted =
                  selectedNode && (e.source === selectedNode.id || e.target === selectedNode.id);
                return (
                  <line
                    key={e.id}
                    x1={s.x}
                    y1={s.y}
                    x2={t.x}
                    y2={t.y}
                    stroke={highlighted ? "#38bdf8" : "rgba(148,163,184,0.22)"}
                    strokeWidth={highlighted ? 2 : 1}
                  />
                );
              })}

              {/* Nodes */}
              {Array.from(positionedNodes.values()).map((n) => {
                const isSelected = selectedNode?.id === n.id;
                const color = NODE_COLORS[n.type] || "#94a3b8";
                const r = Math.min(18, 7 + n.degree * 1.2);
                return (
                  <g
                    key={n.id}
                    onClick={() => setSelectedNode(isSelected ? null : n)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={r + (isSelected ? 4 : 0)}
                      fill={color}
                      fillOpacity={isSelected ? 0.95 : 0.78}
                      stroke={isSelected ? "#ffffff" : "#0a101d"}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                    <text
                      x={n.x}
                      y={n.y + r + 11}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {n.label.length > 16 ? n.label.slice(0, 14) + "…" : n.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </Card>

          <Card className="p-5 space-y-3 max-h-[480px] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold tw-text-primary">
                {selectedNode ? `${selectedNode.label} Connections` : `Verified Edges (${activeEdges.length})`}
              </h3>
              {selectedNode && (
                <button onClick={() => setSelectedNode(null)} className="text-xs text-blue-400 hover:underline cursor-pointer">
                  Clear
                </button>
              )}
            </div>
            <ul className="space-y-2.5 text-xs">
              {activeEdges.slice(0, 35).map((e) => (
                <li key={e.id} className="p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                  <div className="font-medium tw-text-primary">
                    {e.sourceLabel} <span className="text-blue-400 font-mono text-[10px]">—{e.relation}→</span> {e.targetLabel}
                  </div>
                  {e.evidenceNote && <p className="text-[11px] tw-text-muted line-clamp-2">{e.evidenceNote}</p>}
                  {e.evidenceUrl && (
                    <a href={e.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] text-blue-400 hover:underline inline-flex items-center gap-1">
                      Evidence <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

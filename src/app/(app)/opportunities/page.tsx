"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Info, Lightbulb } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/primitives";

interface OpportunityItem {
  id: string;
  title: string;
  problemIdentified: string;
  relevantTechnology: string;
  potentialUsers: string;
  supportingEvidence: Array<{ title: string; url: string; source: string }>;
  existingAlternatives: string | null;
  limitations: string | null;
  suggestedSteps: string[];
  generationMethod: string;
  confidence: string;
}

export default function OpportunitiesPage() {
  const [items, setItems] = useState<OpportunityItem[]>([]);
  const [disclaimer, setDisclaimer] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/opportunities", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || []);
        setDisclaimer(d.disclaimer || "");
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Opportunity Detector"
        title="Signal-Based Opportunity Hypotheses"
        description="Potential product, developer-tooling, and workflow hypotheses derived from multi-source technology adoption signals."
      />

      {disclaimer && (
        <div className="rounded-xl bg-blue-500/10 border border-blue-500/25 p-3.5 text-xs text-blue-300 flex items-start gap-2.5">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{disclaimer}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56" />)}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="w-6 h-6" />}
          title="No hypotheses generated yet"
          description="Cross-source opportunity hypotheses are generated automatically once multiple sources reinforce the same technology cluster."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((o) => (
            <Card key={o.id} hover className="p-5 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="amber">Hypothesis (Unvalidated)</Badge>
                <Badge tone="violet">{o.relevantTechnology}</Badge>
                <Badge tone="neutral">{o.confidence} Signal</Badge>
              </div>
              <h3 className="text-base font-semibold tw-text-primary">{o.title}</h3>
              <p className="text-xs tw-text-secondary">{o.problemIdentified}</p>
              <div className="text-xs space-y-1">
                <div><strong className="tw-text-primary">Potential users:</strong> <span className="tw-text-secondary">{o.potentialUsers}</span></div>
                {o.limitations && <div><strong className="tw-text-primary">Limitations:</strong> <span className="tw-text-muted">{o.limitations}</span></div>}
              </div>
              {o.suggestedSteps.length > 0 && (
                <ul className="list-disc pl-5 text-xs tw-text-secondary space-y-0.5">
                  {o.suggestedSteps.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              )}
              {o.supportingEvidence.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider tw-text-muted">Supporting Signals</p>
                  {o.supportingEvidence.slice(0, 3).map((ev, i) => (
                    <a key={i} href={ev.url} target="_blank" rel="noopener noreferrer" className="block text-xs text-blue-400 hover:underline truncate">
                      {ev.title} <ExternalLink className="w-2.5 h-2.5 inline" />
                    </a>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

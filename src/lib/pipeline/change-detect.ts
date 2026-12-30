import { sha256 } from "../utils";

export interface FieldChangeCandidate {
  entityType: "AI_MODEL" | "REPOSITORY" | "PRODUCT";
  entityId: string;
  entityName: string;
  field: string;
  previousValue: string | null;
  newValue: string | null;
  changeType:
    | "PRICE_CHANGE"
    | "QUOTA_CHANGE"
    | "VERSION_UPDATE"
    | "DEPRECATION"
    | "RELEASE"
    | "STATUS_CHANGE"
    | "FEATURE_UPDATE";
  impact: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  sourceUrl: string | null;
  changeHash: string;
}

export function detectModelChanges(
  existing: {
    id: string;
    name: string;
    inputPricePerM: number | null;
    outputPricePerM: number | null;
    contextWindow: number | null;
    hasFreeTier: boolean;
    isDeprecated: boolean;
    docsUrl: string | null;
  },
  incoming: {
    inputPricePerM?: number | null;
    outputPricePerM?: number | null;
    contextWindow?: number | null;
    hasFreeTier: boolean;
    isDeprecated?: boolean;
    docsUrl?: string | null;
  }
): FieldChangeCandidate[] {
  const changes: FieldChangeCandidate[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const check = (
    field: string,
    prevVal: string | number | boolean | null | undefined,
    newVal: string | number | boolean | null | undefined,
    changeType: FieldChangeCandidate["changeType"],
    impact: FieldChangeCandidate["impact"]
  ) => {
    const p = prevVal === null || prevVal === undefined ? null : String(prevVal).trim();
    const n = newVal === null || newVal === undefined ? null : String(newVal).trim();
    if (p === n || n === null) return;
    // Avoid false alerts on negligible floating-point noise
    if (field.includes("Price") && p !== null && Math.abs(Number(p) - Number(n)) < 0.0001) {
      return;
    }

    changes.push({
      entityType: "AI_MODEL",
      entityId: existing.id,
      entityName: existing.name,
      field,
      previousValue: p,
      newValue: n,
      changeType,
      impact,
      sourceUrl: incoming.docsUrl ?? existing.docsUrl,
      changeHash: sha256(`AI_MODEL:${existing.id}:${field}:${p}:${n}:${today}`),
    });
  };

  if (existing.inputPricePerM !== null && incoming.inputPricePerM !== undefined && incoming.inputPricePerM !== null) {
    check("inputPricePerM", existing.inputPricePerM, incoming.inputPricePerM, "PRICE_CHANGE", "HIGH");
  }
  if (existing.outputPricePerM !== null && incoming.outputPricePerM !== undefined && incoming.outputPricePerM !== null) {
    check("outputPricePerM", existing.outputPricePerM, incoming.outputPricePerM, "PRICE_CHANGE", "HIGH");
  }
  if (existing.contextWindow !== null && incoming.contextWindow) {
    check("contextWindow", existing.contextWindow, incoming.contextWindow, "FEATURE_UPDATE", "MEDIUM");
  }
  if (existing.hasFreeTier !== incoming.hasFreeTier) {
    check("hasFreeTier", existing.hasFreeTier, incoming.hasFreeTier, "QUOTA_CHANGE", "HIGH");
  }
  if (incoming.isDeprecated !== undefined && existing.isDeprecated !== incoming.isDeprecated) {
    check("isDeprecated", existing.isDeprecated, incoming.isDeprecated, "DEPRECATION", "CRITICAL");
  }

  return changes;
}

export function detectRepoChanges(
  existing: { id: string; fullName: string; stars: number; license: string | null; latestRelease: string | null; url: string },
  incoming: { stars: number; license?: string | null; latestRelease?: string | null; url: string }
): FieldChangeCandidate[] {
  const changes: FieldChangeCandidate[] = [];
  const today = new Date().toISOString().slice(0, 10);

  if (existing.license && incoming.license && existing.license !== incoming.license) {
    changes.push({
      entityType: "REPOSITORY",
      entityId: existing.id,
      entityName: existing.fullName,
      field: "license",
      previousValue: existing.license,
      newValue: incoming.license,
      changeType: "STATUS_CHANGE",
      impact: "HIGH",
      sourceUrl: incoming.url,
      changeHash: sha256(`REPO:${existing.id}:license:${existing.license}:${incoming.license}:${today}`),
    });
  }

  if (incoming.latestRelease && existing.latestRelease && incoming.latestRelease !== existing.latestRelease) {
    changes.push({
      entityType: "REPOSITORY",
      entityId: existing.id,
      entityName: existing.fullName,
      field: "latestRelease",
      previousValue: existing.latestRelease,
      newValue: incoming.latestRelease,
      changeType: "RELEASE",
      impact: "MEDIUM",
      sourceUrl: incoming.url,
      changeHash: sha256(`REPO:${existing.id}:rel:${existing.latestRelease}:${incoming.latestRelease}`),
    });
  }

  return changes;
}

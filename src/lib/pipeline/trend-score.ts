export interface TrendScoreInput {
  signalCount: number;
  uniqueSources: number;
  newestTimestampMs: number;
  recent7dCount: number;
  priorCount: number;
}

export interface TrendScoreOutput {
  trendScore: number; // 0-100 explainable composite
  recencyScore: number;
  growthScore: number;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  potentialImpact: "LOW" | "MEDIUM" | "HIGH";
  breakdown: {
    frequency: number; // max 30
    diversity: number; // max 25
    recency: number; // max 25
    growth: number; // max 20
  };
}

/**
 * Explainable deterministic trend scoring based purely on measurable signals:
 * - Signal frequency (0-30 pts)
 * - Independent source diversity (0-25 pts)
 * - Recency of newest signal (0-25 pts)
 * - Recent momentum / growth ratio (0-20 pts)
 */
export function calculateTrendScore(input: TrendScoreInput): TrendScoreOutput {
  const frequency = Math.min(30, Math.round(Math.log2(input.signalCount + 1) * 7.5));
  const diversity = Math.min(25, input.uniqueSources * 6.25);

  const ageHours = Math.max(0, (Date.now() - input.newestTimestampMs) / 3_600_000);
  const recency = Math.max(0, Math.min(25, Math.round(25 * Math.exp(-ageHours / 96))));

  const growthRatio =
    input.priorCount > 0 ? input.recent7dCount / input.priorCount : input.recent7dCount > 0 ? 1.5 : 0;
  const growth = Math.max(0, Math.min(20, Math.round(growthRatio * 10)));

  const trendScore = Math.max(0, Math.min(100, Math.round(frequency + diversity + recency + growth)));

  let confidence: TrendScoreOutput["confidence"] = "LOW";
  if (input.uniqueSources >= 3 && input.signalCount >= 4) confidence = "HIGH";
  else if (input.uniqueSources >= 2 || input.signalCount >= 2) confidence = "MEDIUM";

  let potentialImpact: TrendScoreOutput["potentialImpact"] = "LOW";
  if (trendScore >= 70) potentialImpact = "HIGH";
  else if (trendScore >= 42) potentialImpact = "MEDIUM";

  return {
    trendScore,
    recencyScore: recency,
    growthScore: growth,
    confidence,
    potentialImpact,
    breakdown: {
      frequency,
      diversity: Math.round(diversity),
      recency,
      growth,
    },
  };
}

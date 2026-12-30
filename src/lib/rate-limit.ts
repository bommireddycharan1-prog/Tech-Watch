interface BucketEntry {
  timestamps: number[];
}

const store = new Map<string, BucketEntry>();
let lastCleanup = Date.now();

function cleanup(windowMs: number) {
  const now = Date.now();
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  const cutoff = now - windowMs * 2;
  for (const [key, entry] of store.entries()) {
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
    if (entry.timestamps.length === 0) store.delete(key);
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(
  key: string,
  limit = 120,
  windowMs = 60_000
): RateLimitResult {
  cleanup(windowMs);
  const now = Date.now();
  const windowStart = now - windowMs;
  const existing = store.get(key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > windowStart);

  if (existing.timestamps.length >= limit) {
    store.set(key, existing);
    const oldest = existing.timestamps[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
    };
  }

  existing.timestamps.push(now);
  store.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.timestamps.length),
    resetAt: now + windowMs,
  };
}

export function resetRateLimitsForTest() {
  store.clear();
}

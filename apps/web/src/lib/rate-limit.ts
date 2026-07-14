type Bucket = { timestamps: number[] };

export interface RateLimiter {
  check(key: string): Promise<{
    allowed: boolean;
    retryAfterSeconds?: number;
  }>;
}

/**
 * In-memory sliding-window rate limiter.
 * Interface allows Upstash Redis later without changing callers.
 */
export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs = 60_000,
  ) {}

  async check(key: string): Promise<{
    allowed: boolean;
    retryAfterSeconds?: number;
  }> {
    const now = Date.now();
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter(
      (t) => now - t < this.windowMs,
    );
    if (bucket.timestamps.length >= this.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((this.windowMs - (now - oldest)) / 1000),
      );
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSeconds };
    }
    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return { allowed: true };
  }
}

const limiters = new Map<string, MemoryRateLimiter>();

export function getRateLimiter(
  name: string,
  maxRequests: number,
): MemoryRateLimiter {
  const key = `${name}:${maxRequests}`;
  let limiter = limiters.get(key);
  if (!limiter) {
    limiter = new MemoryRateLimiter(maxRequests);
    limiters.set(key, limiter);
  }
  return limiter;
}

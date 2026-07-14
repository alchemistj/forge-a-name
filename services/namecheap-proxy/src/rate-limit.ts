import type { RateLimiter } from "./types.js";

type Bucket = {
  timestamps: number[];
};

/**
 * Simple sliding-window rate limiter. Redis-compatible interface for later.
 */
export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number = 60_000,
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
      const retryAfterSeconds = Math.ceil(
        (this.windowMs - (now - oldest)) / 1000,
      );
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSeconds: Math.max(1, retryAfterSeconds) };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return { allowed: true };
  }
}

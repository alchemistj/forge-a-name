import type { DomainAvailabilityResult } from "@forge/shared-types";

export interface DomainCheckProvider {
  checkDomains(domains: string[]): Promise<{
    results: DomainAvailabilityResult[];
    errors: Array<{ domain?: string; code: string; message: string }>;
  }>;
}

export interface CacheStore {
  get(key: string): Promise<DomainAvailabilityResult | null>;
  set(
    key: string,
    value: DomainAvailabilityResult,
    ttlSeconds: number,
  ): Promise<void>;
  delete(key: string): Promise<void>;
  size(): Promise<number>;
}

export interface RateLimiter {
  check(key: string): Promise<{
    allowed: boolean;
    retryAfterSeconds?: number;
  }>;
}

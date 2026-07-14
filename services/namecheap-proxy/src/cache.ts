import type { DomainAvailabilityResult } from "@forge/shared-types";
import type { CacheStore } from "./types.js";

type Entry = {
  value: DomainAvailabilityResult;
  expiresAt: number;
};

/**
 * In-memory cache behind an interface so Redis can replace it later.
 */
export class MemoryCacheStore implements CacheStore {
  private readonly store = new Map<string, Entry>();

  async get(key: string): Promise<DomainAvailabilityResult | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return {
      ...entry.value,
      source: "cache",
    };
  }

  async set(
    key: string,
    value: DomainAvailabilityResult,
    ttlSeconds: number,
  ): Promise<void> {
    if (ttlSeconds <= 0) return;
    // Never cache auth/config failures as domain results
    if (value.errorCode === "CONFIG_ERROR" || value.errorCode === "AUTH_ERROR") {
      return;
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async size(): Promise<number> {
    const now = Date.now();
    for (const [key, entry] of this.store) {
      if (now > entry.expiresAt) this.store.delete(key);
    }
    return this.store.size;
  }
}

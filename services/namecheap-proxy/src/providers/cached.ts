import type { DomainAvailabilityResult } from "@forge/shared-types";
import type { CacheStore, DomainCheckProvider } from "../types.js";

/**
 * Wraps a domain provider with cache lookup / store.
 * forceRefresh bypasses cache reads.
 */
export class CachedDomainProvider implements DomainCheckProvider {
  constructor(
    private readonly inner: DomainCheckProvider,
    private readonly cache: CacheStore,
    private readonly ttlSeconds: number,
  ) {}

  async checkDomains(
    domains: string[],
    options?: { forceRefresh?: boolean },
  ): Promise<{
    results: DomainAvailabilityResult[];
    errors: Array<{ domain?: string; code: string; message: string }>;
  }> {
    const forceRefresh = options?.forceRefresh ?? false;
    const unique = [...new Set(domains.map((d) => d.toLowerCase()))];
    const results: DomainAvailabilityResult[] = [];
    const toFetch: string[] = [];
    let cachedCount = 0;

    for (const domain of unique) {
      if (!forceRefresh) {
        const cached = await this.cache.get(domain);
        if (cached) {
          results.push(cached);
          cachedCount += 1;
          continue;
        }
      } else {
        await this.cache.delete(domain);
      }
      toFetch.push(domain);
    }

    let errors: Array<{ domain?: string; code: string; message: string }> = [];
    if (toFetch.length > 0) {
      const fresh = await this.inner.checkDomains(toFetch);
      errors = fresh.errors;
      for (const result of fresh.results) {
        results.push(result);
        // Do not cache config/auth failures
        if (
          result.errorCode !== "CONFIG_ERROR" &&
          result.errorCode !== "AUTH_ERROR"
        ) {
          await this.cache.set(result.domain, result, this.ttlSeconds);
        }
      }
    }

    // Preserve request order
    const byDomain = new Map(results.map((r) => [r.domain.toLowerCase(), r]));
    const ordered = unique.map(
      (d) =>
        byDomain.get(d) ??
        ({
          domain: d,
          status: "unverified",
          available: null,
          isPremium: null,
          premiumRegistrationPrice: null,
          premiumRenewalPrice: null,
          premiumRestorePrice: null,
          premiumTransferPrice: null,
          icannFee: null,
          eapFee: null,
          currency: null,
          description: "Unable to verify",
          errorCode: "MISSING_RESULT",
          checkedAt: new Date().toISOString(),
          source: "namecheap",
        } satisfies DomainAvailabilityResult),
    );

    return {
      results: ordered,
      errors: [
        ...errors,
        ...(cachedCount > 0
          ? []
          : []),
      ],
    };
  }
}

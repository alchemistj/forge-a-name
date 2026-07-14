import { stableHash } from "@forge/domain-core";
import type { DomainAvailabilityResult } from "@forge/shared-types";
import type { DomainCheckProvider } from "../types.js";
import { emptyResult } from "../normalize.js";

const PREMIUM_EXAMPLES: Record<
  string,
  { registration: number; renewal: number }
> = {
  "fluid.com": { registration: 12_500, renewal: 12_500 },
  "frame.com": { registration: 8_900, renewal: 8_900 },
  "brand.io": { registration: 2_499, renewal: 499 },
};

/**
 * Deterministic mock Namecheap provider.
 * Same domain → same outcome every time.
 */
export class MockNamecheapProvider implements DomainCheckProvider {
  async checkDomains(domains: string[]): Promise<{
    results: DomainAvailabilityResult[];
    errors: Array<{ domain?: string; code: string; message: string }>;
  }> {
    const checkedAt = new Date().toISOString();
    const results = domains.map((domain) =>
      this.mockOne(domain.toLowerCase(), checkedAt),
    );
    return { results, errors: [] };
  }

  private mockOne(domain: string, checkedAt: string): DomainAvailabilityResult {
    if (PREMIUM_EXAMPLES[domain]) {
      const prices = PREMIUM_EXAMPLES[domain]!;
      return emptyResult(domain, {
        status: "premium",
        available: true,
        isPremium: true,
        premiumRegistrationPrice: prices.registration,
        premiumRenewalPrice: prices.renewal,
        currency: "USD",
        description: "Mock premium domain (test data)",
        checkedAt,
        source: "mock",
      });
    }

    const hash = stableHash(domain);
    const bucket = hash % 10;

    if (bucket === 0) {
      return emptyResult(domain, {
        status: "unverified",
        available: null,
        description: "Unable to verify (mock test data)",
        errorCode: "MOCK_UNVERIFIED",
        checkedAt,
        source: "mock",
      });
    }

    if (bucket <= 4) {
      return emptyResult(domain, {
        status: "available",
        available: true,
        isPremium: false,
        description: "Available (mock test data)",
        checkedAt,
        source: "mock",
      });
    }

    if (bucket === 5) {
      return emptyResult(domain, {
        status: "premium",
        available: true,
        isPremium: true,
        premiumRegistrationPrice: 199 + (hash % 500),
        premiumRenewalPrice: 99 + (hash % 200),
        currency: "USD",
        description: "Premium (mock test data)",
        checkedAt,
        source: "mock",
      });
    }

    return emptyResult(domain, {
      status: "unavailable",
      available: false,
      isPremium: false,
      description: "Unavailable (mock test data)",
      checkedAt,
      source: "mock",
    });
  }
}

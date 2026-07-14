import { timingSafeEqual } from "node:crypto";
import type { DomainAvailabilityResult } from "@forge/shared-types";
import { stableHash } from "@forge/domain-core";

export function secretsEqual(
  provided: string | undefined | null,
  expected: string | undefined | null,
): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

const PREMIUM_EXAMPLES: Record<
  string,
  { registration: number; renewal: number }
> = {
  "fluid.com": { registration: 12_500, renewal: 12_500 },
  "frame.com": { registration: 8_900, renewal: 8_900 },
  "brand.io": { registration: 2_499, renewal: 499 },
};

function empty(
  domain: string,
  overrides: Partial<DomainAvailabilityResult>,
): DomainAvailabilityResult {
  return {
    domain: domain.toLowerCase(),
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
    description: null,
    errorCode: null,
    checkedAt: new Date().toISOString(),
    source: "mock",
    ...overrides,
  };
}

/** Deterministic mock provider used when DOMAIN_CHECK_MODE is mock/auto without proxy. */
export function mockCheckDomains(
  domains: string[],
): DomainAvailabilityResult[] {
  const checkedAt = new Date().toISOString();
  return domains.map((raw) => {
    const domain = raw.toLowerCase();
    if (PREMIUM_EXAMPLES[domain]) {
      const p = PREMIUM_EXAMPLES[domain]!;
      return empty(domain, {
        status: "premium",
        available: true,
        isPremium: true,
        premiumRegistrationPrice: p.registration,
        premiumRenewalPrice: p.renewal,
        currency: "USD",
        description: "Mock premium domain (test data)",
        checkedAt,
        source: "mock",
      });
    }
    const bucket = stableHash(domain) % 10;
    if (bucket === 0) {
      return empty(domain, {
        status: "unverified",
        available: null,
        description: "Unable to verify (mock test data)",
        errorCode: "MOCK_UNVERIFIED",
        checkedAt,
      });
    }
    if (bucket <= 4) {
      return empty(domain, {
        status: "available",
        available: true,
        isPremium: false,
        description: "Available (mock test data)",
        checkedAt,
      });
    }
    if (bucket === 5) {
      return empty(domain, {
        status: "premium",
        available: true,
        isPremium: true,
        premiumRegistrationPrice: 199 + (stableHash(domain) % 500),
        premiumRenewalPrice: 99 + (stableHash(domain) % 200),
        currency: "USD",
        description: "Premium (mock test data)",
        checkedAt,
      });
    }
    return empty(domain, {
      status: "unavailable",
      available: false,
      isPremium: false,
      description: "Unavailable (mock test data)",
      checkedAt,
    });
  });
}

export async function checkDomainsViaProxy(options: {
  proxyUrl: string;
  sharedSecret: string;
  domains: string[];
  forceRefresh?: boolean;
}): Promise<{
  results: DomainAvailabilityResult[];
  errors: Array<{ domain?: string; code: string; message: string }>;
  mode: "live";
}> {
  const base = options.proxyUrl.replace(/\/$/, "");
  const url = `${base}/v1/domains/check`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-domain-proxy-secret": options.sharedSecret,
      },
      body: JSON.stringify({
        domains: options.domains,
        forceRefresh: options.forceRefresh ?? false,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let message = "Unable to verify domains right now.";
      let code = "PROXY_ERROR";
      try {
        const body = (await response.json()) as {
          error?: { code?: string; message?: string };
        };
        code = body.error?.code ?? code;
        message = body.error?.message ?? message;
      } catch {
        // ignore
      }
      throw Object.assign(new Error(message), { code, status: response.status });
    }

    const body = (await response.json()) as {
      results: DomainAvailabilityResult[];
      errors?: Array<{ domain?: string; code: string; message: string }>;
    };

    return {
      results: body.results ?? [],
      errors: body.errors ?? [],
      mode: "live",
    };
  } finally {
    clearTimeout(timeout);
  }
}

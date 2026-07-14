import type { DomainAvailabilityResult } from "@forge/shared-types";

export function emptyResult(
  domain: string,
  overrides: Partial<DomainAvailabilityResult> = {},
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
    source: "namecheap",
    ...overrides,
  };
}

function parseOptionalNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value));
  if (!Number.isFinite(n)) return null;
  return n;
}

function parseBool(value: unknown): boolean | null {
  if (value == null) return null;
  const s = String(value).toLowerCase();
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  return null;
}

type DomainCheckAttrs = Record<string, unknown>;

/**
 * Normalize a single Namecheap DomainCheckResult element attributes into our result type.
 * Missing or ambiguous attributes → unverified (never available).
 */
export function normalizeDomainCheckAttrs(
  domain: string,
  attrs: DomainCheckAttrs,
  checkedAt: string,
  source: DomainAvailabilityResult["source"] = "namecheap",
): DomainAvailabilityResult {
  const availableRaw = parseBool(attrs.Available ?? attrs.available);
  const isPremium = parseBool(
    attrs.IsPremiumName ?? attrs.isPremiumName ?? attrs.Premium,
  );

  const premiumRegistrationPrice = parseOptionalNumber(
    attrs.PremiumRegistrationPrice ?? attrs.premiumRegistrationPrice,
  );
  const premiumRenewalPrice = parseOptionalNumber(
    attrs.PremiumRenewalPrice ?? attrs.premiumRenewalPrice,
  );
  const premiumRestorePrice = parseOptionalNumber(
    attrs.PremiumRestorePrice ?? attrs.premiumRestorePrice,
  );
  const premiumTransferPrice = parseOptionalNumber(
    attrs.PremiumTransferPrice ?? attrs.premiumTransferPrice,
  );
  const icannFee = parseOptionalNumber(attrs.IcannFee ?? attrs.icannFee);
  const eapFee = parseOptionalNumber(attrs.EapFee ?? attrs.eapFee);

  let status: DomainAvailabilityResult["status"] = "unverified";
  let available: boolean | null = null;

  if (isPremium === true) {
    status = "premium";
    available = availableRaw === true ? true : availableRaw === false ? false : true;
  } else if (availableRaw === true) {
    status = "available";
    available = true;
  } else if (availableRaw === false) {
    status = "unavailable";
    available = false;
  } else {
    status = "unverified";
    available = null;
  }

  const description =
    typeof attrs.Description === "string"
      ? attrs.Description
      : typeof attrs.description === "string"
        ? attrs.description
        : null;

  return emptyResult(domain, {
    status,
    available,
    isPremium: isPremium ?? (status === "premium" ? true : null),
    premiumRegistrationPrice,
    premiumRenewalPrice,
    premiumRestorePrice,
    premiumTransferPrice,
    icannFee,
    eapFee,
    currency:
      typeof attrs.Currency === "string"
        ? attrs.Currency
        : status === "premium"
          ? "USD"
          : null,
    description,
    checkedAt,
    source,
  });
}

export function chunkDomains(domains: string[], size = 50): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < domains.length; i += size) {
    chunks.push(domains.slice(i, i + size));
  }
  return chunks;
}

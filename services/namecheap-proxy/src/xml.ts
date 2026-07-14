import { XMLParser } from "fast-xml-parser";
import type { DomainAvailabilityResult } from "@forge/shared-types";
import { emptyResult, normalizeDomainCheckAttrs } from "./normalize.js";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  removeNSPrefix: true,
  trimValues: true,
});

export type ParsedNamecheapResponse = {
  apiOk: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  results: DomainAvailabilityResult[];
};

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Safely parse Namecheap domains.check XML into normalized results.
 * Never labels a missing domain as available.
 */
export function parseDomainsCheckXml(
  xml: string,
  requestedDomains: string[],
  checkedAt = new Date().toISOString(),
): ParsedNamecheapResponse {
  const trimmed = xml.trim();
  if (!trimmed.startsWith("<")) {
    return {
      apiOk: false,
      errorCode: "INVALID_XML",
      errorMessage: "Unable to parse Namecheap response.",
      results: requestedDomains.map((domain) =>
        emptyResult(domain, {
          status: "unverified",
          available: null,
          errorCode: "INVALID_XML",
          description: "Unable to verify",
          checkedAt,
        }),
      ),
    };
  }

  let parsed: unknown;
  try {
    parsed = parser.parse(xml);
  } catch {
    return {
      apiOk: false,
      errorCode: "INVALID_XML",
      errorMessage: "Unable to parse Namecheap response.",
      results: requestedDomains.map((domain) =>
        emptyResult(domain, {
          status: "unverified",
          available: null,
          errorCode: "INVALID_XML",
          description: "Unable to verify",
          checkedAt,
        }),
      ),
    };
  }

  const root = (parsed as { ApiResponse?: Record<string, unknown> })
    ?.ApiResponse;
  if (!root || typeof root !== "object") {
    return {
      apiOk: false,
      errorCode: "MALFORMED_RESPONSE",
      errorMessage: "Malformed Namecheap response.",
      results: requestedDomains.map((domain) =>
        emptyResult(domain, {
          status: "unverified",
          errorCode: "MALFORMED_RESPONSE",
          description: "Unable to verify",
          checkedAt,
        }),
      ),
    };
  }

  const status = String(root.Status ?? root.status ?? "").toLowerCase();
  const apiOk = status === "ok";

  const errorsNode = (root.Errors as { Error?: unknown } | undefined)?.Error;
  const errorItems = asArray(errorsNode).filter(Boolean) as Array<
    Record<string, unknown> | string
  >;
  let errorCode: string | null = null;
  let errorMessage: string | null = null;
  if (errorItems.length > 0) {
    const first = errorItems[0]!;
    if (typeof first === "string") {
      errorMessage = first;
      errorCode = "NAMECHEAP_ERROR";
    } else {
      errorMessage =
        typeof first["#text"] === "string"
          ? first["#text"]
          : typeof first.Message === "string"
            ? first.Message
            : "Namecheap API error";
      errorCode =
        first.Number != null
          ? String(first.Number)
          : first.Code != null
            ? String(first.Code)
            : "NAMECHEAP_ERROR";
    }
  }

  if (!apiOk) {
    return {
      apiOk: false,
      errorCode: errorCode ?? "API_ERROR",
      errorMessage: errorMessage ?? "Namecheap API returned an error.",
      results: requestedDomains.map((domain) =>
        emptyResult(domain, {
          status: "unverified",
          available: null,
          errorCode: errorCode ?? "API_ERROR",
          description: "Unable to verify",
          checkedAt,
        }),
      ),
    };
  }

  const commandResponse = root.CommandResponse as
    | Record<string, unknown>
    | undefined;
  const domainCheck = commandResponse?.DomainCheckResult;
  const domainItems = asArray(domainCheck).filter(Boolean) as Array<
    Record<string, unknown>
  >;

  const byDomain = new Map<string, DomainAvailabilityResult>();
  for (const item of domainItems) {
    const domainName = String(item.Domain ?? item.domain ?? "").toLowerCase();
    if (!domainName) continue;
    byDomain.set(
      domainName,
      normalizeDomainCheckAttrs(domainName, item, checkedAt, "namecheap"),
    );
  }

  const results = requestedDomains.map((domain) => {
    const key = domain.toLowerCase();
    const found = byDomain.get(key);
    if (found) return found;
    // Unknown / missing result → unverified, never available
    return emptyResult(domain, {
      status: "unverified",
      available: null,
      errorCode: "MISSING_RESULT",
      description: "Unable to verify",
      checkedAt,
      source: "namecheap",
    });
  });

  return {
    apiOk: true,
    errorCode,
    errorMessage,
    results,
  };
}

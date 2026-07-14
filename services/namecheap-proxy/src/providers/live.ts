import type { DomainAvailabilityResult } from "@forge/shared-types";
import type { ProxyEnv } from "../config.js";
import { getNamecheapBaseUrl } from "../config.js";
import { chunkDomains, emptyResult } from "../normalize.js";
import type { DomainCheckProvider } from "../types.js";
import { parseDomainsCheckXml } from "../xml.js";

export type FetchLike = (
  input: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

/**
 * Live Namecheap domains.check client.
 * Command is hardcoded — never accepted from clients.
 */
export class LiveNamecheapProvider implements DomainCheckProvider {
  constructor(
    private readonly env: ProxyEnv,
    private readonly fetchImpl: FetchLike = fetch as FetchLike,
  ) {}

  validateConfig(): { ok: true } | { ok: false; message: string } {
    if (
      !this.env.NAMECHEAP_API_USER ||
      !this.env.NAMECHEAP_API_KEY ||
      !this.env.NAMECHEAP_USERNAME ||
      !this.env.NAMECHEAP_CLIENT_IP
    ) {
      return {
        ok: false,
        message: "Namecheap credentials are incomplete.",
      };
    }
    return { ok: true };
  }

  async checkDomains(domains: string[]): Promise<{
    results: DomainAvailabilityResult[];
    errors: Array<{ domain?: string; code: string; message: string }>;
  }> {
    const config = this.validateConfig();
    if (!config.ok) {
      const checkedAt = new Date().toISOString();
      return {
        results: domains.map((domain) =>
          emptyResult(domain, {
            status: "unverified",
            available: null,
            errorCode: "CONFIG_ERROR",
            description: "Unable to verify",
            checkedAt,
            source: "namecheap",
          }),
        ),
        errors: [{ code: "CONFIG_ERROR", message: config.message }],
      };
    }

    const batches = chunkDomains(domains, 50);
    const allResults: DomainAvailabilityResult[] = [];
    const errors: Array<{ domain?: string; code: string; message: string }> =
      [];

    for (const batch of batches) {
      try {
        const batchResult = await this.checkBatch(batch);
        allResults.push(...batchResult.results);
        if (batchResult.error) {
          errors.push(batchResult.error);
        }
      } catch (err) {
        const checkedAt = new Date().toISOString();
        const code =
          err instanceof Error && err.name === "TimeoutError"
            ? "TIMEOUT"
            : err instanceof Error && err.name === "AbortError"
              ? "TIMEOUT"
              : "NETWORK_ERROR";
        const message =
          code === "TIMEOUT"
            ? "Namecheap request timed out."
            : "Namecheap request failed.";
        errors.push({ code, message });
        for (const domain of batch) {
          allResults.push(
            emptyResult(domain, {
              status: "unverified",
              available: null,
              errorCode: code,
              description: "Unable to verify",
              checkedAt,
              source: "namecheap",
            }),
          );
        }
      }
    }

    return { results: allResults, errors };
  }

  private async checkBatch(domains: string[]): Promise<{
    results: DomainAvailabilityResult[];
    error?: { code: string; message: string };
  }> {
    const baseUrl = getNamecheapBaseUrl(this.env.NAMECHEAP_ENV);
    const params = new URLSearchParams({
      ApiUser: this.env.NAMECHEAP_API_USER,
      ApiKey: this.env.NAMECHEAP_API_KEY,
      UserName: this.env.NAMECHEAP_USERNAME,
      ClientIp: this.env.NAMECHEAP_CLIENT_IP,
      Command: "namecheap.domains.check",
      DomainList: domains.join(","),
    });

    const url = `${baseUrl}?${params.toString()}`;
    const controller = new AbortController();
    const timeout = setTimeout(
      () => {
        const err = new Error("Timeout");
        err.name = "TimeoutError";
        controller.abort(err);
      },
      this.env.NAMECHEAP_TIMEOUT_MS,
    );

    try {
      const response = await this.fetchImpl(url, {
        signal: controller.signal,
      });
      const text = await response.text();

      if (!response.ok) {
        const checkedAt = new Date().toISOString();
        return {
          results: domains.map((domain) =>
            emptyResult(domain, {
              status: "unverified",
              errorCode: "HTTP_ERROR",
              description: "Unable to verify",
              checkedAt,
            }),
          ),
          error: {
            code: "HTTP_ERROR",
            message: `Upstream returned HTTP ${response.status}.`,
          },
        };
      }

      // Never log the URL (contains credentials in query string)
      const parsed = parseDomainsCheckXml(text, domains);
      return {
        results: parsed.results,
        error: parsed.apiOk
          ? undefined
          : {
              code: parsed.errorCode ?? "API_ERROR",
              message: parsed.errorMessage ?? "Namecheap API error.",
            },
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

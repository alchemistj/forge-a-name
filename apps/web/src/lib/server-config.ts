import { z } from "zod";
import type { IntegrationMode } from "@forge/shared-types";

const modeSchema = z.enum(["mock", "live", "auto"]);

function parseMode(value: string | undefined, fallback: IntegrationMode): IntegrationMode {
  const parsed = modeSchema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

export type WebServerConfig = {
  domainCheckMode: IntegrationMode;
  domainProxyUrl: string;
  domainProxySharedSecret: string;
  domainProxyConfigured: boolean;
  resolvedDomainMode: "mock" | "live";
  aiSuggestionsEnabled: boolean;
  aiMode: IntegrationMode;
  openaiApiKey: string;
  openaiModel: string;
  openaiConfigured: boolean;
  resolvedAiMode: "mock" | "live";
  purchaseUrlTemplate: string;
  maxDomainsPerCheck: number;
  domainCheckRateLimitPerMinute: number;
  aiRateLimitPerMinute: number;
  maxCandidatesDefault: number;
  defaultTlds: string[];
  supportedTlds: string[];
  appName: string;
  buildVersion: string;
  isDevelopment: boolean;
};

function csv(value: string | undefined, fallback: string[]): string[] {
  if (!value?.trim()) return fallback;
  return value
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^\./, ""))
    .filter(Boolean);
}

/**
 * Server-only configuration. Never import this module from client components.
 */
export function getServerConfig(
  env: NodeJS.ProcessEnv = process.env,
): WebServerConfig {
  const domainCheckMode = parseMode(env.DOMAIN_CHECK_MODE, "auto");
  const domainProxyUrl = (env.DOMAIN_PROXY_URL ?? "").trim();
  const domainProxySharedSecret = (env.DOMAIN_PROXY_SHARED_SECRET ?? "").trim();
  const domainProxyConfigured = Boolean(
    domainProxyUrl && domainProxySharedSecret,
  );

  let resolvedDomainMode: "mock" | "live" = "mock";
  if (domainCheckMode === "mock") {
    resolvedDomainMode = "mock";
  } else if (domainCheckMode === "live") {
    resolvedDomainMode = "live";
  } else {
    resolvedDomainMode = domainProxyConfigured ? "live" : "mock";
  }

  const aiSuggestionsEnabled =
    env.AI_SUGGESTIONS_ENABLED === "true" ||
    env.AI_SUGGESTIONS_ENABLED === "1" ||
    // Local DX: when unset in development, enable mock AI
    (env.AI_SUGGESTIONS_ENABLED == null && env.NODE_ENV !== "production");
  const aiMode = parseMode(env.AI_MODE, "auto");
  const openaiApiKey = (env.OPENAI_API_KEY ?? "").trim();
  const openaiModel = (env.OPENAI_MODEL ?? "gpt-4o-mini").trim();
  const openaiConfigured = Boolean(openaiApiKey);

  let resolvedAiMode: "mock" | "live" = "mock";
  if (!aiSuggestionsEnabled) {
    resolvedAiMode = "mock";
  } else if (aiMode === "mock") {
    resolvedAiMode = "mock";
  } else if (aiMode === "live") {
    resolvedAiMode = "live";
  } else {
    resolvedAiMode = openaiConfigured ? "live" : "mock";
  }

  return {
    domainCheckMode,
    domainProxyUrl,
    domainProxySharedSecret,
    domainProxyConfigured,
    resolvedDomainMode,
    aiSuggestionsEnabled,
    aiMode,
    openaiApiKey,
    openaiModel,
    openaiConfigured,
    resolvedAiMode,
    purchaseUrlTemplate:
      (env.NAMECHEAP_PURCHASE_URL_TEMPLATE ?? "").trim() ||
      "https://www.namecheap.com/domains/registration/results/?domain={domain}",
    maxDomainsPerCheck: Number(env.DOMAIN_CHECK_MAX_DOMAINS ?? 100) || 100,
    domainCheckRateLimitPerMinute:
      Number(env.DOMAIN_CHECK_RATE_LIMIT_PER_MINUTE ?? 30) || 30,
    aiRateLimitPerMinute: Number(env.AI_RATE_LIMIT_PER_MINUTE ?? 10) || 10,
    maxCandidatesDefault: Number(env.MAX_CANDIDATES_DEFAULT ?? 500) || 500,
    defaultTlds: csv(env.NEXT_PUBLIC_DEFAULT_TLDS, ["com"]),
    supportedTlds: csv(env.NEXT_PUBLIC_SUPPORTED_TLDS, [
      "com",
      "net",
      "org",
      "co",
      "io",
    ]),
    appName: env.NEXT_PUBLIC_APP_NAME ?? "Fluid Frame Domain Finder",
    buildVersion: env.NEXT_PUBLIC_BUILD_VERSION ?? "1.0.0",
    isDevelopment: env.NODE_ENV !== "production",
  };
}

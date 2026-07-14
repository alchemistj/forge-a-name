import { NextResponse } from "next/server";
import { getServerConfig } from "@/lib/server-config";

export const runtime = "nodejs";

/**
 * Development-only diagnostics. In production returns minimal safe info.
 * Never exposes secrets or missing-secret details in production.
 */
export async function GET() {
  const config = getServerConfig();

  if (!config.isDevelopment) {
    return NextResponse.json({
      appName: config.appName,
      buildVersion: config.buildVersion,
    });
  }

  return NextResponse.json({
    appName: config.appName,
    buildVersion: config.buildVersion,
    domainMode: config.resolvedDomainMode,
    domainCheckModeSetting: config.domainCheckMode,
    proxyConfigured: config.domainProxyConfigured,
    aiMode: config.resolvedAiMode,
    aiModeSetting: config.aiMode,
    aiSuggestionsEnabled: config.aiSuggestionsEnabled,
    openaiConfigured: config.openaiConfigured,
    // Never include keys, secrets, or proxy URL path details beyond boolean
  });
}

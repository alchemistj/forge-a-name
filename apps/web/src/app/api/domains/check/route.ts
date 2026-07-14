import { NextResponse } from "next/server";
import { DomainCheckRequestSchema } from "@forge/shared-types";
import { getServerConfig } from "@/lib/server-config";
import { getRateLimiter } from "@/lib/rate-limit";
import {
  checkDomainsViaProxy,
  mockCheckDomains,
} from "@/lib/domain-check";

export const runtime = "nodejs";

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "local";
}

export async function POST(request: Request) {
  const config = getServerConfig();
  const limiter = getRateLimiter(
    "domain-check",
    config.domainCheckRateLimitPerMinute,
  );
  const rate = await limiter.check(clientKey(request));
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Too many domain checks. Please try again shortly.",
          retryAfterSeconds: rate.retryAfterSeconds,
        },
      },
      {
        status: 429,
        headers: rate.retryAfterSeconds
          ? { "Retry-After": String(rate.retryAfterSeconds) }
          : undefined,
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON body.",
        },
      },
      { status: 400 },
    );
  }

  const parsed = DomainCheckRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message:
            "Provide a domains array with 1–500 valid domain name strings.",
        },
      },
      { status: 400 },
    );
  }

  const domains = [
    ...new Set(
      parsed.data.domains.map((d) => d.trim().toLowerCase()).filter(Boolean),
    ),
  ];

  if (domains.length > config.maxDomainsPerCheck) {
    return NextResponse.json(
      {
        error: {
          code: "TOO_MANY_DOMAINS",
          message: `You can check up to ${config.maxDomainsPerCheck} domains per request.`,
        },
      },
      { status: 400 },
    );
  }

  const domainPattern =
    /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
  const invalid = domains.find((d) => !domainPattern.test(d));
  if (invalid) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_DOMAIN",
          message: `Malformed domain: ${invalid}`,
        },
      },
      { status: 400 },
    );
  }

  // Live mode requires complete proxy configuration
  if (
    config.domainCheckMode === "live" &&
    !config.domainProxyConfigured
  ) {
    return NextResponse.json(
      {
        error: {
          code: "CONFIG_INCOMPLETE",
          message: "Domain checking is temporarily unavailable.",
        },
      },
      { status: 503 },
    );
  }

  try {
    if (config.resolvedDomainMode === "mock") {
      const results = mockCheckDomains(domains);
      return NextResponse.json({
        results,
        errors: [],
        meta: {
          checked: results.length,
          cached: 0,
          mode: "mock" as const,
        },
      });
    }

    const proxyResult = await checkDomainsViaProxy({
      proxyUrl: config.domainProxyUrl,
      sharedSecret: config.domainProxySharedSecret,
      domains,
      forceRefresh: parsed.data.forceRefresh,
    });

    return NextResponse.json({
      results: proxyResult.results,
      errors: proxyResult.errors,
      meta: {
        checked: proxyResult.results.length,
        mode: "live" as const,
      },
    });
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : "UPSTREAM_FAILURE";
    const status =
      err && typeof err === "object" && "status" in err
        ? Number((err as { status: number }).status)
        : 502;

    return NextResponse.json(
      {
        error: {
          code,
          message: "Unable to verify domains right now.",
        },
      },
      { status: status >= 400 && status < 600 ? status : 502 },
    );
  }
}

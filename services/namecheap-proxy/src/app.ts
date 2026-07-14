import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { DomainCheckRequestSchema } from "@forge/shared-types";
import { secretsEqual, SHARED_SECRET_HEADER } from "./auth.js";
import type { ProxyEnv } from "./config.js";
import type { CacheStore, DomainCheckProvider, RateLimiter } from "./types.js";
import type { CachedDomainProvider } from "./providers/cached.js";

export type AppDeps = {
  env: ProxyEnv;
  provider: DomainCheckProvider;
  cachedProvider: CachedDomainProvider;
  cache: CacheStore;
  rateLimiter: RateLimiter;
  startedAt: number;
};

function jsonError(
  res: Response,
  status: number,
  code: string,
  message: string,
  retryAfterSeconds?: number,
) {
  if (retryAfterSeconds != null) {
    res.setHeader("Retry-After", String(retryAfterSeconds));
  }
  return res.status(status).json({
    error: { code, message, retryAfterSeconds },
  });
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));

  if (deps.env.ALLOWED_WEB_APP_ORIGIN) {
    app.use((req, res, next) => {
      res.setHeader("Access-Control-Allow-Origin", deps.env.ALLOWED_WEB_APP_ORIGIN);
      res.setHeader("Access-Control-Allow-Headers", `Content-Type, ${SHARED_SECRET_HEADER}`);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  app.get("/health", async (_req, res) => {
    const cacheSize = await deps.cache.size();
    res.json({
      ok: true,
      service: "namecheap-proxy",
      version: deps.env.SERVICE_VERSION,
      environment: deps.env.NODE_ENV,
      namecheapMode: deps.env.useMock ? "mock" : deps.env.NAMECHEAP_ENV,
      clientIpConfigured: Boolean(deps.env.NAMECHEAP_CLIENT_IP),
      cache: {
        backend: "memory",
        entries: cacheSize,
        ttlSeconds: deps.env.NAMECHEAP_CACHE_TTL_SECONDS,
      },
      uptimeSeconds: Math.floor((Date.now() - deps.startedAt) / 1000),
    });
  });

  app.post("/v1/domains/check", async (req, res) => {
    const secret = req.header(SHARED_SECRET_HEADER);
    if (
      !deps.env.DOMAIN_PROXY_SHARED_SECRET ||
      !secretsEqual(secret, deps.env.DOMAIN_PROXY_SHARED_SECRET)
    ) {
      return jsonError(res, 401, "UNAUTHORIZED", "Authentication required.");
    }

    const rate = await deps.rateLimiter.check("namecheap-upstream");
    if (!rate.allowed) {
      return jsonError(
        res,
        429,
        "RATE_LIMITED",
        "Too many domain checks. Please try again shortly.",
        rate.retryAfterSeconds,
      );
    }

    const parsed = DomainCheckRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return jsonError(
        res,
        400,
        "INVALID_REQUEST",
        "Request body is invalid. Provide a domains array of 1–500 domain names.",
      );
    }

    const domains = [
      ...new Set(
        parsed.data.domains
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];

    // Basic domain shape validation
    const domainPattern =
      /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
    const invalid = domains.filter((d) => !domainPattern.test(d));
    if (invalid.length > 0) {
      return jsonError(
        res,
        400,
        "INVALID_DOMAIN",
        `One or more domains are malformed (example: ${invalid[0]}).`,
      );
    }

    try {
      const { results, errors } = await deps.cachedProvider.checkDomains(
        domains,
        { forceRefresh: parsed.data.forceRefresh },
      );

      const cached = results.filter((r) => r.source === "cache").length;

      return res.json({
        results,
        errors: errors.map((e) => ({
          domain: e.domain,
          code: e.code,
          message: e.message,
        })),
        meta: {
          checked: results.length,
          cached,
          mode: deps.env.useMock ? "mock" : "live",
        },
      });
    } catch {
      return jsonError(
        res,
        502,
        "UPSTREAM_FAILURE",
        "Unable to verify domains right now.",
      );
    }
  });

  // Explicitly reject any registration / account-style paths
  app.all(
    [
      "/v1/domains/create",
      "/v1/domains/register",
      "/v1/domains/renew",
      "/v1/dns",
      "/v1/account",
      "/v1/billing",
    ],
    (_req, res) => {
      return jsonError(
        res,
        404,
        "NOT_SUPPORTED",
        "This proxy only supports domain availability checks.",
      );
    },
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    void _next;
    if (err instanceof SyntaxError) {
      return jsonError(res, 400, "INVALID_JSON", "Malformed JSON body.");
    }
    return jsonError(res, 500, "INTERNAL_ERROR", "Unexpected server error.");
  });

  return app;
}

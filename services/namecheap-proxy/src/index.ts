import { loadEnv } from "./config.js";
import { MemoryCacheStore } from "./cache.js";
import { MemoryRateLimiter } from "./rate-limit.js";
import { createApp } from "./app.js";
import { MockNamecheapProvider } from "./providers/mock.js";
import { LiveNamecheapProvider } from "./providers/live.js";
import { CachedDomainProvider } from "./providers/cached.js";
import type { DomainCheckProvider } from "./types.js";

function createProvider(env: ReturnType<typeof loadEnv>): DomainCheckProvider {
  if (env.useMock) {
    return new MockNamecheapProvider();
  }
  return new LiveNamecheapProvider(env);
}

export function buildServer(env = loadEnv()): {
  app: ReturnType<typeof createApp>;
  env: ReturnType<typeof loadEnv>;
  cache: MemoryCacheStore;
  provider: DomainCheckProvider;
  cachedProvider: CachedDomainProvider;
} {
  const cache = new MemoryCacheStore();
  const rateLimiter = new MemoryRateLimiter(
    env.NAMECHEAP_MAX_REQUESTS_PER_MINUTE,
  );
  const provider = createProvider(env);
  const cachedProvider = new CachedDomainProvider(
    provider,
    cache,
    env.NAMECHEAP_CACHE_TTL_SECONDS,
  );

  const app = createApp({
    env,
    provider,
    cachedProvider,
    cache,
    rateLimiter,
    startedAt: Date.now(),
  });

  return { app, env, cache, provider, cachedProvider };
}

async function main() {
  const { app, env } = buildServer();

  if (!env.DOMAIN_PROXY_SHARED_SECRET) {
    console.warn(
      "[namecheap-proxy] DOMAIN_PROXY_SHARED_SECRET is not set. Authenticated routes will reject requests.",
    );
  }

  if (env.useMock) {
    console.info(
      "[namecheap-proxy] Running in MOCK mode (Namecheap credentials incomplete or FORCE_MOCK=true).",
    );
  } else {
    console.info(
      `[namecheap-proxy] Running in LIVE mode (${env.NAMECHEAP_ENV}).`,
    );
  }

  const server = app.listen(env.PORT, () => {
    console.info(`[namecheap-proxy] Listening on port ${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.info(`[namecheap-proxy] ${signal} received, shutting down…`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("index.ts") ||
    process.argv[1].endsWith("index.js"));

if (isDirectRun) {
  main().catch((err) => {
    console.error("[namecheap-proxy] Fatal error", err instanceof Error ? err.message : "unknown");
    process.exit(1);
  });
}

export { main };

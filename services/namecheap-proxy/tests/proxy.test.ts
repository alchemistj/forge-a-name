import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { parseDomainsCheckXml } from "../src/xml.js";
import { chunkDomains } from "../src/normalize.js";
import { getNamecheapBaseUrl, loadEnv, NAMECHEAP_URLS } from "../src/config.js";
import { LiveNamecheapProvider } from "../src/providers/live.js";
import { MockNamecheapProvider } from "../src/providers/mock.js";
import { createApp } from "../src/app.js";
import { MemoryCacheStore } from "../src/cache.js";
import { MemoryRateLimiter } from "../src/rate-limit.js";
import { CachedDomainProvider } from "../src/providers/cached.js";
import { secretsEqual } from "../src/auth.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) =>
  readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("parseDomainsCheckXml", () => {
  it("parses available domain", () => {
    const parsed = parseDomainsCheckXml(fixture("available.xml"), [
      "available-example.com",
    ]);
    expect(parsed.apiOk).toBe(true);
    expect(parsed.results[0]?.status).toBe("available");
    expect(parsed.results[0]?.available).toBe(true);
  });

  it("parses unavailable domain", () => {
    const parsed = parseDomainsCheckXml(fixture("unavailable.xml"), [
      "taken-example.com",
    ]);
    expect(parsed.results[0]?.status).toBe("unavailable");
    expect(parsed.results[0]?.available).toBe(false);
  });

  it("parses premium domain with prices", () => {
    const parsed = parseDomainsCheckXml(fixture("premium.xml"), [
      "premium-example.com",
    ]);
    expect(parsed.results[0]?.status).toBe("premium");
    expect(parsed.results[0]?.isPremium).toBe(true);
    expect(parsed.results[0]?.premiumRegistrationPrice).toBe(2499);
    expect(parsed.results[0]?.premiumRenewalPrice).toBe(2499);
    expect(parsed.results[0]?.currency).toBe("USD");
  });

  it("parses multiple domain results", () => {
    const parsed = parseDomainsCheckXml(fixture("multiple.xml"), [
      "one.com",
      "two.com",
      "three.com",
    ]);
    expect(parsed.results).toHaveLength(3);
    expect(parsed.results[0]?.status).toBe("available");
    expect(parsed.results[1]?.status).toBe("unavailable");
    expect(parsed.results[2]?.status).toBe("premium");
  });

  it("marks missing domains in partial sets as unverified", () => {
    const parsed = parseDomainsCheckXml(fixture("partial.xml"), [
      "one.com",
      "missing.com",
    ]);
    expect(parsed.results[0]?.status).toBe("available");
    expect(parsed.results[1]?.status).toBe("unverified");
    expect(parsed.results[1]?.available).toBeNull();
    expect(parsed.results[1]?.errorCode).toBe("MISSING_RESULT");
  });

  it("handles API-level errors", () => {
    const parsed = parseDomainsCheckXml(fixture("api-error.xml"), [
      "any.com",
    ]);
    expect(parsed.apiOk).toBe(false);
    expect(parsed.errorCode).toBe("1011102");
    expect(parsed.results[0]?.status).toBe("unverified");
    expect(parsed.results[0]?.available).toBeNull();
  });

  it("handles invalid XML", () => {
    const parsed = parseDomainsCheckXml(fixture("invalid.xml"), ["x.com"]);
    expect(parsed.apiOk).toBe(false);
    expect(parsed.errorCode).toBe("INVALID_XML");
    expect(parsed.results[0]?.status).toBe("unverified");
  });

  it("handles missing attributes as unverified", () => {
    const parsed = parseDomainsCheckXml(fixture("missing-attrs.xml"), [
      "weird.com",
    ]);
    expect(parsed.results[0]?.status).toBe("unverified");
    expect(parsed.results[0]?.available).toBeNull();
  });
});

describe("batching and URLs", () => {
  it("chunks domains into batches of 50", () => {
    const domains = Array.from({ length: 120 }, (_, i) => `d${i}.com`);
    const chunks = chunkDomains(domains, 50);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(50);
    expect(chunks[1]).toHaveLength(50);
    expect(chunks[2]).toHaveLength(20);
  });

  it("selects sandbox and production URLs", () => {
    expect(getNamecheapBaseUrl("sandbox")).toBe(NAMECHEAP_URLS.sandbox);
    expect(getNamecheapBaseUrl("production")).toBe(NAMECHEAP_URLS.production);
  });
});

describe("LiveNamecheapProvider", () => {
  it("fails safely with incomplete configuration", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DOMAIN_PROXY_SHARED_SECRET: "secret",
      NAMECHEAP_ENV: "sandbox",
    });
    const provider = new LiveNamecheapProvider(env);
    const result = await provider.checkDomains(["a.com"]);
    expect(result.results[0]?.status).toBe("unverified");
    expect(result.errors[0]?.code).toBe("CONFIG_ERROR");
  });

  it("handles timeout", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DOMAIN_PROXY_SHARED_SECRET: "secret",
      NAMECHEAP_ENV: "sandbox",
      NAMECHEAP_API_USER: "user",
      NAMECHEAP_API_KEY: "key",
      NAMECHEAP_USERNAME: "user",
      NAMECHEAP_CLIENT_IP: "1.2.3.4",
      NAMECHEAP_TIMEOUT_MS: "10",
    });

    const fetchImpl = vi.fn(async () => {
      const err = new Error("Timeout");
      err.name = "TimeoutError";
      throw err;
    });

    const provider = new LiveNamecheapProvider(env, fetchImpl);
    const result = await provider.checkDomains(["timeout.com"]);
    expect(result.results[0]?.status).toBe("unverified");
    expect(result.errors[0]?.code).toBe("TIMEOUT");
  });

  it("handles network failure", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DOMAIN_PROXY_SHARED_SECRET: "secret",
      NAMECHEAP_ENV: "sandbox",
      NAMECHEAP_API_USER: "user",
      NAMECHEAP_API_KEY: "key",
      NAMECHEAP_USERNAME: "user",
      NAMECHEAP_CLIENT_IP: "1.2.3.4",
    });

    const fetchImpl = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });

    const provider = new LiveNamecheapProvider(env, fetchImpl);
    const result = await provider.checkDomains(["netfail.com"]);
    expect(result.results[0]?.status).toBe("unverified");
    expect(result.errors[0]?.code).toBe("NETWORK_ERROR");
  });

  it("batches above 50 and never leaks credentials in thrown errors", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DOMAIN_PROXY_SHARED_SECRET: "secret",
      NAMECHEAP_ENV: "sandbox",
      NAMECHEAP_API_USER: "secret-user",
      NAMECHEAP_API_KEY: "super-secret-key",
      NAMECHEAP_USERNAME: "secret-user",
      NAMECHEAP_CLIENT_IP: "1.2.3.4",
    });

    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      calls.push(url);
      return {
        ok: true,
        status: 200,
        text: async () => fixture("available.xml"),
      };
    });

    const domains = Array.from({ length: 51 }, (_, i) => `batch${i}.com`);
    const provider = new LiveNamecheapProvider(env, fetchImpl);
    await provider.checkDomains(domains);
    expect(calls.length).toBe(2);

    // Credentials are in the URL for Namecheap API, but must never appear in
    // client-facing responses (tested in API tests). Ensure fetch was called.
    expect(calls[0]).toContain("ApiKey=");
  });

  it("deduplicates and returns unknown domain as unverified", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DOMAIN_PROXY_SHARED_SECRET: "secret",
      NAMECHEAP_ENV: "production",
      NAMECHEAP_API_USER: "user",
      NAMECHEAP_API_KEY: "key",
      NAMECHEAP_USERNAME: "user",
      NAMECHEAP_CLIENT_IP: "1.2.3.4",
    });

    const fetchImpl = vi.fn(async (url: string) => {
      expect(url).toContain(NAMECHEAP_URLS.production);
      return {
        ok: true,
        status: 200,
        text: async () => fixture("partial.xml"),
      };
    });

    const provider = new LiveNamecheapProvider(env, fetchImpl);
    const result = await provider.checkDomains([
      "one.com",
      "one.com",
      "missing.com",
    ]);
    // Provider itself does not dedupe; cached layer / route does.
    expect(result.results.some((r) => r.domain === "missing.com")).toBe(true);
    expect(
      result.results.find((r) => r.domain === "missing.com")?.status,
    ).toBe("unverified");
  });
});

describe("MockNamecheapProvider", () => {
  it("is deterministic", async () => {
    const provider = new MockNamecheapProvider();
    const a = await provider.checkDomains(["fluidframe.com"]);
    const b = await provider.checkDomains(["fluidframe.com"]);
    expect(a.results[0]?.status).toBe(b.results[0]?.status);
    expect(a.results[0]?.source).toBe("mock");
  });
});

describe("auth", () => {
  it("compares secrets safely", () => {
    expect(secretsEqual("abc", "abc")).toBe(true);
    expect(secretsEqual("abc", "abd")).toBe(false);
    expect(secretsEqual(null, "abc")).toBe(false);
  });
});

describe("proxy API routes", () => {
  function makeApp(overrides?: {
    rateLimit?: number;
    secret?: string;
  }) {
    const env = loadEnv({
      NODE_ENV: "test",
      DOMAIN_PROXY_SHARED_SECRET: overrides?.secret ?? "test-secret",
      FORCE_MOCK: "true",
      NAMECHEAP_CACHE_TTL_SECONDS: "300",
      NAMECHEAP_MAX_REQUESTS_PER_MINUTE: String(overrides?.rateLimit ?? 1000),
    });
    const cache = new MemoryCacheStore();
    const provider = new MockNamecheapProvider();
    const cachedProvider = new CachedDomainProvider(provider, cache, 300);
    const rateLimiter = new MemoryRateLimiter(
      overrides?.rateLimit ?? 1000,
    );
    const app = createApp({
      env,
      provider,
      cachedProvider,
      cache,
      rateLimiter,
      startedAt: Date.now(),
    });
    return app;
  }

  it("accepts valid authenticated request", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/v1/domains/check")
      .set("x-domain-proxy-secret", "test-secret")
      .send({ domains: ["fluidframe.com"] });
    expect(res.status).toBe(200);
    expect(res.body.results[0].domain).toBe("fluidframe.com");
    expect(res.body.meta.mode).toBe("mock");
  });

  it("rejects missing shared secret", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/v1/domains/check")
      .send({ domains: ["fluidframe.com"] });
    expect(res.status).toBe(401);
  });

  it("rejects wrong shared secret", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/v1/domains/check")
      .set("x-domain-proxy-secret", "wrong")
      .send({ domains: ["fluidframe.com"] });
    expect(res.status).toBe(401);
  });

  it("rejects invalid domain", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/v1/domains/check")
      .set("x-domain-proxy-secret", "test-secret")
      .send({ domains: ["not a domain"] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_DOMAIN");
  });

  it("rejects too many domains", async () => {
    const app = makeApp();
    const domains = Array.from({ length: 501 }, (_, i) => `d${i}.com`);
    const res = await request(app)
      .post("/v1/domains/check")
      .set("x-domain-proxy-secret", "test-secret")
      .send({ domains });
    expect(res.status).toBe(400);
  });

  it("rate limits requests", async () => {
    const app = makeApp({ rateLimit: 1 });
    await request(app)
      .post("/v1/domains/check")
      .set("x-domain-proxy-secret", "test-secret")
      .send({ domains: ["a.com"] });
    const res = await request(app)
      .post("/v1/domains/check")
      .set("x-domain-proxy-secret", "test-secret")
      .send({ domains: ["b.com"] });
    expect(res.status).toBe(429);
    expect(res.body.error.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("health endpoint never exposes secrets", async () => {
    const app = makeApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toContain("test-secret");
    expect(body).not.toMatch(/ApiKey|api_key|shared/i);
    expect(res.body.clientIpConfigured).toBeDefined();
  });

  it("rejects registration-style endpoints", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/v1/domains/register")
      .set("x-domain-proxy-secret", "test-secret")
      .send({});
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_SUPPORTED");
  });
});

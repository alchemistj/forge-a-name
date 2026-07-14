import { describe, expect, it } from "vitest";
import { POST as checkPost } from "../src/app/api/domains/check/route";
import { POST as aiPost } from "../src/app/api/ai/suggest/route";

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/domains/check", () => {
  it("accepts a valid mock-mode request", async () => {
    process.env.DOMAIN_CHECK_MODE = "mock";
    process.env.DOMAIN_PROXY_URL = "";
    process.env.DOMAIN_PROXY_SHARED_SECRET = "";
    process.env.DOMAIN_CHECK_RATE_LIMIT_PER_MINUTE = "1000";

    const res = await checkPost(
      jsonRequest("http://localhost/api/domains/check", {
        domains: ["fluidframe.com", "clearframe.com"],
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toHaveLength(2);
    expect(body.meta.mode).toBe("mock");
    expect(["available", "unavailable", "premium", "unverified"]).toContain(
      body.results[0].status,
    );
  });

  it("rejects invalid domain", async () => {
    process.env.DOMAIN_CHECK_MODE = "mock";
    const res = await checkPost(
      jsonRequest("http://localhost/api/domains/check", {
        domains: ["not a domain"],
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_DOMAIN");
  });

  it("rejects too many domains for configured max", async () => {
    process.env.DOMAIN_CHECK_MODE = "mock";
    process.env.DOMAIN_CHECK_MAX_DOMAINS = "2";
    const res = await checkPost(
      jsonRequest("http://localhost/api/domains/check", {
        domains: ["a.com", "b.com", "c.com"],
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("TOO_MANY_DOMAINS");
  });

  it("live mode with incomplete config fails safely", async () => {
    process.env.DOMAIN_CHECK_MODE = "live";
    process.env.DOMAIN_PROXY_URL = "";
    process.env.DOMAIN_PROXY_SHARED_SECRET = "";
    const res = await checkPost(
      jsonRequest("http://localhost/api/domains/check", {
        domains: ["a.com"],
      }),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe("CONFIG_INCOMPLETE");
    expect(JSON.stringify(body)).not.toMatch(/secret|api[_-]?key/i);
  });

  it("auto mode without credentials uses mock", async () => {
    process.env.DOMAIN_CHECK_MODE = "auto";
    process.env.DOMAIN_PROXY_URL = "";
    process.env.DOMAIN_PROXY_SHARED_SECRET = "";
    const res = await checkPost(
      jsonRequest("http://localhost/api/domains/check", {
        domains: ["autotest.com"],
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.meta.mode).toBe("mock");
  });
});

describe("POST /api/ai/suggest", () => {
  it("returns mock suggestions when enabled", async () => {
    process.env.AI_SUGGESTIONS_ENABLED = "true";
    process.env.AI_MODE = "mock";
    process.env.OPENAI_API_KEY = "";
    process.env.AI_RATE_LIMIT_PER_MINUTE = "1000";

    const res = await aiPost(
      jsonRequest("http://localhost/api/ai/suggest", {
        words: ["fluid", "frame"],
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.relatedWords.length).toBeGreaterThan(0);
    expect(body.meta.mode).toBe("mock");
    expect(JSON.stringify(body)).not.toMatch(/"available"/);
  });

  it("rejects when AI disabled", async () => {
    process.env.AI_SUGGESTIONS_ENABLED = "false";
    const res = await aiPost(
      jsonRequest("http://localhost/api/ai/suggest", {
        words: ["fluid"],
      }),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe("AI_DISABLED");
  });

  it("live mode without API key fails safely", async () => {
    process.env.AI_SUGGESTIONS_ENABLED = "true";
    process.env.AI_MODE = "live";
    process.env.OPENAI_API_KEY = "";
    const res = await aiPost(
      jsonRequest("http://localhost/api/ai/suggest", {
        words: ["fluid"],
      }),
    );
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("AI_CONFIG_INCOMPLETE");
  });

  it("rejects invalid request", async () => {
    process.env.AI_SUGGESTIONS_ENABLED = "true";
    process.env.AI_MODE = "mock";
    const res = await aiPost(
      jsonRequest("http://localhost/api/ai/suggest", {
        words: [],
      }),
    );
    expect(res.status).toBe(400);
  });
});

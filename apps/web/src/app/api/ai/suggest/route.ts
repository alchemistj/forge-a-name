import { NextResponse } from "next/server";
import { AiSuggestRequestSchema } from "@forge/shared-types";
import { getServerConfig } from "@/lib/server-config";
import { getRateLimiter } from "@/lib/rate-limit";
import { createAiProvider } from "@/lib/ai";

export const runtime = "nodejs";

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "local";
}

export async function POST(request: Request) {
  const config = getServerConfig();

  if (!config.aiSuggestionsEnabled) {
    return NextResponse.json(
      {
        error: {
          code: "AI_DISABLED",
          message: "AI suggestions are disabled.",
        },
      },
      { status: 503 },
    );
  }

  const limiter = getRateLimiter("ai-suggest", config.aiRateLimitPerMinute);
  const rate = await limiter.check(clientKey(request));
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Too many AI requests. Please try again shortly.",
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
        error: { code: "INVALID_JSON", message: "Malformed JSON body." },
      },
      { status: 400 },
    );
  }

  const parsed = AiSuggestRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "Provide a words array with 1–40 short words.",
        },
      },
      { status: 400 },
    );
  }

  if (config.aiMode === "live" && !config.openaiConfigured) {
    return NextResponse.json(
      {
        error: {
          code: "AI_CONFIG_INCOMPLETE",
          message: "AI suggestions are temporarily unavailable.",
        },
      },
      { status: 503 },
    );
  }

  try {
    const provider = createAiProvider({
      mode: config.resolvedAiMode,
      apiKey: config.openaiApiKey,
      model: config.openaiModel,
    });
    const suggestions = await provider.suggest(parsed.data);
    return NextResponse.json({
      ...suggestions,
      meta: { mode: config.resolvedAiMode },
    });
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : "AI_FAILURE";
    return NextResponse.json(
      {
        error: {
          code,
          message: "Unable to generate suggestions right now.",
        },
      },
      { status: 502 },
    );
  }
}

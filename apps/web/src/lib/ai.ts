import { z } from "zod";
import {
  AiSuggestRequestSchema,
  AiSuggestResponseSchema,
  type AiSuggestRequest,
  type AiSuggestResponse,
} from "@forge/shared-types";

export interface AiSuggestionProvider {
  suggest(input: AiSuggestRequest): Promise<AiSuggestResponse>;
}

const SYNONYM_MAP: Record<string, string[]> = {
  fluid: ["flow", "liquid", "adaptive", "smooth", "stream"],
  frame: ["structure", "form", "outline", "scaffold", "canvas"],
  clear: ["lucid", "bright", "pure", "crisp", "vivid"],
  bright: ["vivid", "radiant", "keen", "spark", "glow"],
  site: ["web", "hub", "space", "place", "portal"],
  growth: ["scale", "rise", "bloom", "boost", "expand"],
  brand: ["mark", "identity", "signal", "badge", "crest"],
  market: ["trade", "exchange", "commerce", "store", "mart"],
  studio: ["lab", "atelier", "workshop", "forge", "works"],
  digital: ["cyber", "online", "pixel", "byte", "net"],
};

const PREFIXES = ["get", "try", "my", "go", "use"];
const SUFFIXES = ["ly", "hq", "lab", "co", "app"];

function capSuggestions(response: AiSuggestResponse): AiSuggestResponse {
  return AiSuggestResponseSchema.parse({
    relatedWords: response.relatedWords.slice(0, 20).map((rw) => ({
      word: rw.word.slice(0, 64),
      suggestions: rw.suggestions.slice(0, 12),
    })),
    brandIdeas: response.brandIdeas.slice(0, 12),
    prefixes: (response.prefixes ?? []).slice(0, 12),
    suffixes: (response.suffixes ?? []).slice(0, 12),
    suggestedGroups: (response.suggestedGroups ?? []).slice(0, 5),
  });
}

/**
 * Deterministic mock AI — never returns availability fields.
 */
export class MockAiProvider implements AiSuggestionProvider {
  async suggest(input: AiSuggestRequest): Promise<AiSuggestResponse> {
    const words = input.words.map((w) => w.toLowerCase().trim()).filter(Boolean);

    const relatedWords = words.slice(0, 12).map((word) => {
      const mapped = SYNONYM_MAP[word] ?? [
        `${word}ly`,
        `${word}ify`,
        word.length > 4 ? word.slice(0, -1) : `${word}s`,
        `neo${word}`,
      ];
      return { word, suggestions: mapped.slice(0, 5) };
    });

    const brandIdeas = [];
    for (let i = 0; i < Math.min(words.length - 1, 6); i++) {
      const a = words[i]!;
      const b = words[i + 1]!;
      brandIdeas.push({
        name: `${capitalize(a)}${capitalize(b)}`,
        reason: `Combines “${a}” with “${b}” into a brandable compound (mock suggestion).`,
      });
    }
    if (brandIdeas.length === 0 && words[0]) {
      brandIdeas.push({
        name: `${capitalize(words[0])}ly`,
        reason: "Simple phonetic brand twist (mock suggestion).",
      });
    }

    return capSuggestions({
      relatedWords,
      brandIdeas,
      prefixes: PREFIXES,
      suffixes: SUFFIXES,
      suggestedGroups: [
        {
          label: "Related concepts",
          words: relatedWords.flatMap((r) => r.suggestions).slice(0, 8),
        },
      ],
    });
  }
}

function capitalize(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

const OpenAiJsonSchema = z.object({
  relatedWords: z
    .array(
      z.object({
        word: z.string(),
        suggestions: z.array(z.string()),
      }),
    )
    .default([]),
  brandIdeas: z
    .array(
      z.object({
        name: z.string(),
        reason: z.string(),
      }),
    )
    .default([]),
  prefixes: z.array(z.string()).optional().default([]),
  suffixes: z.array(z.string()).optional().default([]),
  suggestedGroups: z
    .array(
      z.object({
        label: z.string().optional(),
        words: z.array(z.string()),
      }),
    )
    .optional()
    .default([]),
});

export class OpenAiSuggestionProvider implements AiSuggestionProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async suggest(input: AiSuggestRequest): Promise<AiSuggestResponse> {
    const validated = AiSuggestRequestSchema.parse(input);

    const system = [
      "You help brainstorm domain-name word ideas.",
      "Return ONLY valid JSON matching the schema.",
      "Never claim a domain is available, registered, taken, or priced.",
      "Never invent Namecheap pricing or perform domain checks.",
      "Do not include availability, registered, price, or status fields.",
      "Keep suggestions short and brandable.",
    ].join(" ");

    const user = JSON.stringify({
      words: validated.words,
      industry: validated.industry ?? null,
      tone: validated.tone ?? null,
      schema: {
        relatedWords: [{ word: "string", suggestions: ["string"] }],
        brandIdeas: [{ name: "string", reason: "string" }],
        prefixes: ["string"],
        suffixes: ["string"],
        suggestedGroups: [{ label: "string", words: ["string"] }],
      },
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.7,
          max_tokens: 800,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error("AI provider request failed.");
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("AI provider returned empty content.");
      }

      let json: unknown;
      try {
        json = JSON.parse(content);
      } catch {
        throw new Error("AI provider returned invalid JSON.");
      }

      // Strip any availability-like fields if the model sneaks them in
      const sanitized = sanitizeAiPayload(json);
      const loose = OpenAiJsonSchema.safeParse(sanitized);
      if (!loose.success) {
        throw new Error("AI provider returned unexpected shape.");
      }

      return capSuggestions(loose.data);
    } finally {
      clearTimeout(timeout);
    }
  }
}

function sanitizeAiPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeAiPayload);
  }
  if (value && typeof value === "object") {
    const banned = new Set([
      "available",
      "availability",
      "registered",
      "isRegistered",
      "price",
      "premium",
      "status",
      "namecheap",
    ]);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (banned.has(k)) continue;
      out[k] = sanitizeAiPayload(v);
    }
    return out;
  }
  return value;
}

export function createAiProvider(options: {
  mode: "mock" | "live";
  apiKey: string;
  model: string;
}): AiSuggestionProvider {
  if (options.mode === "live") {
    if (!options.apiKey) {
      throw Object.assign(new Error("OpenAI API key is not configured."), {
        code: "AI_CONFIG_INCOMPLETE",
      });
    }
    return new OpenAiSuggestionProvider(options.apiKey, options.model);
  }
  return new MockAiProvider();
}

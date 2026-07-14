import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  DOMAIN_PROXY_SHARED_SECRET: z.string().min(1).optional(),
  NAMECHEAP_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  NAMECHEAP_API_USER: z.string().optional().default(""),
  NAMECHEAP_API_KEY: z.string().optional().default(""),
  NAMECHEAP_USERNAME: z.string().optional().default(""),
  NAMECHEAP_CLIENT_IP: z.string().optional().default(""),
  NAMECHEAP_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  NAMECHEAP_CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(300),
  NAMECHEAP_MAX_REQUESTS_PER_MINUTE: z.coerce
    .number()
    .int()
    .positive()
    .default(30),
  ALLOWED_WEB_APP_ORIGIN: z.string().optional().default(""),
  FORCE_MOCK: z
    .string()
    .optional()
    .transform((v) => v === "true" || v === "1"),
  SERVICE_VERSION: z.string().default("1.0.0"),
});

export type ProxyEnv = z.infer<typeof envSchema> & {
  namecheapConfigured: boolean;
  useMock: boolean;
};

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): ProxyEnv {
  const parsed = envSchema.parse(raw);
  const namecheapConfigured = Boolean(
    parsed.NAMECHEAP_API_USER &&
      parsed.NAMECHEAP_API_KEY &&
      parsed.NAMECHEAP_USERNAME &&
      parsed.NAMECHEAP_CLIENT_IP,
  );
  const useMock = Boolean(parsed.FORCE_MOCK) || !namecheapConfigured;

  return {
    ...parsed,
    namecheapConfigured,
    useMock,
  };
}

export const NAMECHEAP_URLS = {
  sandbox: "https://api.sandbox.namecheap.com/xml.response",
  production: "https://api.namecheap.com/xml.response",
} as const;

export function getNamecheapBaseUrl(
  env: "sandbox" | "production",
): string {
  return NAMECHEAP_URLS[env];
}

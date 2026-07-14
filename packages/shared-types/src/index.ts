import { z } from "zod";

/** Availability status. Only Namecheap (or mock/cache of Namecheap) may set available/unavailable/premium. */
export const DomainAvailabilityStatusSchema = z.enum([
  "available",
  "unavailable",
  "premium",
  "unverified",
]);
export type DomainAvailabilityStatus = z.infer<
  typeof DomainAvailabilityStatusSchema
>;

export const DomainResultSourceSchema = z.enum(["namecheap", "mock", "cache"]);
export type DomainResultSource = z.infer<typeof DomainResultSourceSchema>;

export const DomainAvailabilityResultSchema = z.object({
  domain: z.string().min(1),
  status: DomainAvailabilityStatusSchema,
  available: z.boolean().nullable(),
  isPremium: z.boolean().nullable(),
  premiumRegistrationPrice: z.number().nullable(),
  premiumRenewalPrice: z.number().nullable(),
  premiumRestorePrice: z.number().nullable(),
  premiumTransferPrice: z.number().nullable(),
  icannFee: z.number().nullable(),
  eapFee: z.number().nullable(),
  currency: z.string().nullable(),
  description: z.string().nullable(),
  errorCode: z.string().nullable(),
  checkedAt: z.string().datetime({ offset: true }).or(z.string().min(1)),
  source: DomainResultSourceSchema,
});
export type DomainAvailabilityResult = z.infer<
  typeof DomainAvailabilityResultSchema
>;

/** UI-only states before/during a check. Never set by Namecheap provider. */
export type DomainUiStatus =
  | "not_checked"
  | "checking"
  | "available"
  | "unavailable"
  | "premium"
  | "unverified"
  | "error";

export const DomainCheckRequestSchema = z.object({
  domains: z
    .array(z.string().min(1).max(253))
    .min(1)
    .max(500),
  forceRefresh: z.boolean().optional().default(false),
});
export type DomainCheckRequest = z.infer<typeof DomainCheckRequestSchema>;

export const DomainCheckResponseSchema = z.object({
  results: z.array(DomainAvailabilityResultSchema),
  errors: z
    .array(
      z.object({
        domain: z.string().optional(),
        code: z.string(),
        message: z.string(),
      }),
    )
    .optional()
    .default([]),
  meta: z
    .object({
      checked: z.number().int().nonnegative(),
      cached: z.number().int().nonnegative().optional(),
      mode: z.enum(["mock", "live"]).optional(),
    })
    .optional(),
});
export type DomainCheckResponse = z.infer<typeof DomainCheckResponseSchema>;

export const AiRelatedWordSchema = z.object({
  word: z.string().min(1).max(64),
  suggestions: z.array(z.string().min(1).max(64)).max(12),
});
export type AiRelatedWord = z.infer<typeof AiRelatedWordSchema>;

export const AiBrandIdeaSchema = z.object({
  name: z.string().min(1).max(64),
  reason: z.string().min(1).max(280),
});
export type AiBrandIdea = z.infer<typeof AiBrandIdeaSchema>;

export const AiSuggestResponseSchema = z.object({
  relatedWords: z.array(AiRelatedWordSchema).max(20),
  brandIdeas: z.array(AiBrandIdeaSchema).max(12),
  prefixes: z.array(z.string().min(1).max(32)).max(12).optional().default([]),
  suffixes: z.array(z.string().min(1).max(32)).max(12).optional().default([]),
  suggestedGroups: z
    .array(
      z.object({
        label: z.string().max(64).optional(),
        words: z.array(z.string().min(1).max(64)).max(20),
      }),
    )
    .max(5)
    .optional()
    .default([]),
});
export type AiSuggestResponse = z.infer<typeof AiSuggestResponseSchema>;

export const AiSuggestRequestSchema = z.object({
  words: z.array(z.string().min(1).max(64)).min(1).max(40),
  industry: z.string().max(80).optional(),
  tone: z.string().max(80).optional(),
});
export type AiSuggestRequest = z.infer<typeof AiSuggestRequestSchema>;

export const DEFAULT_TLDS = ["com", "net", "org", "co", "io"] as const;
export type SupportedTld = (typeof DEFAULT_TLDS)[number] | string;

export const CombinationOrderModeSchema = z.enum([
  "current",
  "reverse",
  "permutations",
]);
export type CombinationOrderMode = z.infer<typeof CombinationOrderModeSchema>;

export const WordGroupSchema = z.object({
  id: z.string().min(1),
  label: z.string().max(64).optional(),
  words: z.array(z.string()),
  enabled: z.boolean().default(true),
});
export type WordGroup = z.infer<typeof WordGroupSchema>;

export const GenerationOptionsSchema = z.object({
  orderMode: CombinationOrderModeSchema.default("current"),
  allowHyphens: z.boolean().default(false),
  prefixes: z.array(z.string()).default([]),
  suffixes: z.array(z.string()).default([]),
  tlds: z.array(z.string().min(2).max(24)).min(1).default(["com"]),
  maxCandidates: z.number().int().positive().max(5000).default(500),
  maxLabelLength: z.number().int().positive().max(63).default(63),
});
export type GenerationOptions = z.infer<typeof GenerationOptionsSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryAfterSeconds: z.number().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const IntegrationModeSchema = z.enum(["mock", "live", "auto"]);
export type IntegrationMode = z.infer<typeof IntegrationModeSchema>;

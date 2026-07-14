/**
 * Parse raw word input from a textarea or paste.
 * Supports one word per line and comma-separated values.
 * Does not aggressively rewrite meaning — only splits and light-trims.
 */
export function parseWordInput(raw: string): string[] {
  if (!raw.trim()) return [];

  const parts = raw
    .split(/[\n,]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  return dedupeCaseInsensitive(parts);
}

/**
 * Normalize a single word token for domain label assembly.
 * Spaces become separators (removed for joining later as word boundaries).
 * Unsupported punctuation is stripped. Hyphens inside words are kept if valid.
 */
export function normalizeWord(raw: string): string | null {
  let value = raw.trim().toLowerCase();
  if (!value) return null;

  // Translate spaces into word-boundary separators for multi-word pastes in one line
  value = value.replace(/\s+/g, "-");

  // Remove unsupported punctuation (keep letters, digits, hyphens)
  value = value.replace(/[^a-z0-9-]/g, "");

  // Collapse duplicate separators
  value = value.replace(/-+/g, "-");

  // Strip leading/trailing hyphens
  value = value.replace(/^-+|-+$/g, "");

  if (!value) return null;
  if (value.length > 63) return null;

  return value;
}

export function normalizeWords(words: string[]): string[] {
  const normalized: string[] = [];
  for (const word of words) {
    const n = normalizeWord(word);
    if (n) normalized.push(n);
  }
  return dedupeCaseInsensitive(normalized);
}

export function dedupeCaseInsensitive(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/**
 * Validate a domain label (left of the TLD).
 * Rejects empty, too-long, leading/trailing hyphen, consecutive hyphens at edges.
 */
export function isValidDomainLabel(label: string): boolean {
  if (!label) return false;
  if (label.length < 1 || label.length > 63) return false;
  if (label.startsWith("-") || label.endsWith("-")) return false;
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label) && label.length > 1) {
    return false;
  }
  if (label.length === 1 && !/^[a-z0-9]$/.test(label)) return false;
  return true;
}

export function normalizeTld(tld: string): string | null {
  let value = tld.trim().toLowerCase();
  if (value.startsWith(".")) value = value.slice(1);
  if (!/^[a-z0-9-]{2,24}$/.test(value)) return null;
  if (value.startsWith("-") || value.endsWith("-")) return null;
  return value;
}

export function buildFullDomain(label: string, tld: string): string | null {
  const normalizedLabel = label.toLowerCase().trim();
  const normalizedTld = normalizeTld(tld);
  if (!normalizedTld) return null;
  if (!isValidDomainLabel(normalizedLabel)) return null;
  const full = `${normalizedLabel}.${normalizedTld}`;
  if (full.length > 253) return null;
  return full;
}

/**
 * Stable string hash for deterministic mock outcomes.
 */
export function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

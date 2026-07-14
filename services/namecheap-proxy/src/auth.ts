import { timingSafeEqual } from "node:crypto";

/**
 * Timing-safe shared-secret comparison.
 */
export function secretsEqual(
  provided: string | undefined | null,
  expected: string | undefined | null,
): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    // Compare against itself to keep timing flatter, then fail
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

export const SHARED_SECRET_HEADER = "x-domain-proxy-secret";

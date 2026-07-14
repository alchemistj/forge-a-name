import type { CombinationOrderMode, WordGroup } from "@forge/shared-types";
import {
  buildFullDomain,
  dedupeCaseInsensitive,
  isValidDomainLabel,
  normalizeTld,
  normalizeWord,
  normalizeWords,
} from "./normalize.js";

export type GenerateCandidatesInput = {
  groups: WordGroup[];
  orderMode: CombinationOrderMode;
  allowHyphens: boolean;
  prefixes?: string[];
  suffixes?: string[];
  tlds: string[];
  maxCandidates?: number;
  maxLabelLength?: number;
};

export type GenerateCandidatesResult = {
  domains: string[];
  labels: string[];
  capped: boolean;
  totalBeforeCap: number;
  maxCandidates: number;
};

function cartesian<T>(arrays: T[][]): T[][] {
  if (arrays.length === 0) return [];
  return arrays.reduce<T[][]>(
    (acc, curr) => {
      if (acc.length === 0) {
        return curr.map((item) => [item]);
      }
      const next: T[][] = [];
      for (const prefix of acc) {
        for (const item of curr) {
          next.push([...prefix, item]);
        }
      }
      return next;
    },
    [],
  );
}

function permute<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const results: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const perm of permute(rest)) {
      results.push([items[i]!, ...perm]);
    }
  }
  return results;
}

function getEnabledGroups(groups: WordGroup[]): WordGroup[] {
  return groups.filter((g) => g.enabled && normalizeWords(g.words).length > 0);
}

function orderGroupSets(
  groups: WordGroup[],
  orderMode: CombinationOrderMode,
): WordGroup[][] {
  switch (orderMode) {
    case "current":
      return [groups];
    case "reverse":
      return [[...groups].reverse()];
    case "permutations": {
      // Cap permutations to avoid combinatorial explosion (max 5 groups → 120)
      if (groups.length > 5) {
        return [groups];
      }
      return permute(groups);
    }
    default:
      return [groups];
  }
}

function joinParts(parts: string[], withHyphen: boolean): string {
  return withHyphen ? parts.join("-") : parts.join("");
}

function applyAffixes(
  labels: string[],
  prefixes: string[],
  suffixes: string[],
  allowHyphens: boolean,
): string[] {
  const result: string[] = [...labels];
  const sep = allowHyphens ? "-" : "";

  for (const label of labels) {
    for (const prefix of prefixes) {
      const p = normalizeWord(prefix);
      if (!p) continue;
      result.push(`${p}${sep}${label}`);
    }
    for (const suffix of suffixes) {
      const s = normalizeWord(suffix);
      if (!s) continue;
      result.push(`${label}${sep}${s}`);
    }
  }

  return result;
}

/**
 * Deterministic domain combination engine.
 * Does not use AI. Caps candidates safely before availability checks.
 */
export function generateCandidates(
  input: GenerateCandidatesInput,
): GenerateCandidatesResult {
  const maxCandidates = input.maxCandidates ?? 500;
  const maxLabelLength = input.maxLabelLength ?? 63;
  const prefixes = normalizeWords(input.prefixes ?? []);
  const suffixes = normalizeWords(input.suffixes ?? []);
  const tlds = dedupeCaseInsensitive(
    input.tlds
      .map((t) => normalizeTld(t))
      .filter((t): t is string => Boolean(t)),
  );

  if (tlds.length === 0) {
    return {
      domains: [],
      labels: [],
      capped: false,
      totalBeforeCap: 0,
      maxCandidates,
    };
  }

  const enabled = getEnabledGroups(input.groups);
  if (enabled.length < 2) {
    // Still allow single-group + affixes, but product expects 2–5 groups.
    // Generate from available groups if at least one word exists.
  }

  if (enabled.length === 0) {
    return {
      domains: [],
      labels: [],
      capped: false,
      totalBeforeCap: 0,
      maxCandidates,
    };
  }

  const orderedSets = orderGroupSets(enabled, input.orderMode);
  const joinModes = input.allowHyphens ? [false, true] : [false];
  const labelSet = new Set<string>();

  for (const groupSet of orderedSets) {
    const wordLists = groupSet.map((g) => normalizeWords(g.words));
    if (wordLists.some((list) => list.length === 0)) continue;

    const combos = cartesian(wordLists);
    for (const combo of combos) {
      for (const withHyphen of joinModes) {
        // When allowHyphens is true we generate both joined and hyphenated.
        // When false, only joined.
        const useHyphen = withHyphen && input.allowHyphens;
        const label = joinParts(combo, useHyphen);
        if (!label) continue;
        if (label.length > maxLabelLength) continue;
        if (!isValidDomainLabel(label)) continue;
        labelSet.add(label);
      }
    }
  }

  let labels = applyAffixes(
    [...labelSet],
    prefixes,
    suffixes,
    input.allowHyphens,
  );

  labels = dedupeCaseInsensitive(
    labels.filter(
      (label) =>
        label.length <= maxLabelLength && isValidDomainLabel(label),
    ),
  );

  const domains: string[] = [];
  for (const label of labels) {
    for (const tld of tlds) {
      const full = buildFullDomain(label, tld);
      if (full) domains.push(full);
    }
  }

  const uniqueDomains = dedupeCaseInsensitive(domains);
  const totalBeforeCap = uniqueDomains.length;
  const capped = totalBeforeCap > maxCandidates;
  const limited = uniqueDomains.slice(0, maxCandidates);

  const limitedLabels = dedupeCaseInsensitive(
    limited.map((d) => d.slice(0, d.lastIndexOf("."))),
  );

  return {
    domains: limited,
    labels: limitedLabels,
    capped,
    totalBeforeCap,
    maxCandidates,
  };
}

export function filterDomains(
  domains: string[],
  options: {
    beginsWith?: string;
    endsWith?: string;
    contains?: string;
    excludeHyphens?: boolean;
    maxLength?: number;
  },
): string[] {
  const begins = options.beginsWith?.toLowerCase().trim() ?? "";
  const ends = options.endsWith?.toLowerCase().trim() ?? "";
  const contains = options.contains?.toLowerCase().trim() ?? "";

  return domains.filter((domain) => {
    const lower = domain.toLowerCase();
    const label = lower.includes(".")
      ? lower.slice(0, lower.lastIndexOf("."))
      : lower;

    if (begins && !label.startsWith(begins)) return false;
    if (ends && !label.endsWith(ends)) return false;
    if (contains && !label.includes(contains)) return false;
    if (options.excludeHyphens && label.includes("-")) return false;
    if (options.maxLength != null && label.length > options.maxLength) {
      return false;
    }
    return true;
  });
}

export type SortableDomainRow = {
  domain: string;
  available?: boolean | null;
  isPremium?: boolean | null;
  premiumRegistrationPrice?: number | null;
  status?: string;
};

export type DomainSortMode =
  | "alpha"
  | "shortest"
  | "available_first"
  | "premium_price";

export function sortDomainRows<T extends SortableDomainRow>(
  rows: T[],
  mode: DomainSortMode,
): T[] {
  const copy = [...rows];
  switch (mode) {
    case "alpha":
      return copy.sort((a, b) => a.domain.localeCompare(b.domain));
    case "shortest":
      return copy.sort((a, b) => {
        const la = a.domain.indexOf(".");
        const lb = b.domain.indexOf(".");
        const lenA = la >= 0 ? la : a.domain.length;
        const lenB = lb >= 0 ? lb : b.domain.length;
        return lenA - lenB || a.domain.localeCompare(b.domain);
      });
    case "available_first":
      return copy.sort((a, b) => {
        const score = (row: SortableDomainRow) => {
          if (row.available === true && row.isPremium !== true) return 0;
          if (row.isPremium === true) return 1;
          if (row.available === false) return 3;
          return 2;
        };
        return score(a) - score(b) || a.domain.localeCompare(b.domain);
      });
    case "premium_price":
      return copy.sort((a, b) => {
        const pa = a.premiumRegistrationPrice;
        const pb = b.premiumRegistrationPrice;
        if (pa == null && pb == null) return a.domain.localeCompare(b.domain);
        if (pa == null) return 1;
        if (pb == null) return -1;
        return pa - pb || a.domain.localeCompare(b.domain);
      });
    default:
      return copy;
  }
}

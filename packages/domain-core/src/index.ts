export {
  parseWordInput,
  normalizeWord,
  normalizeWords,
  dedupeCaseInsensitive,
  isValidDomainLabel,
  normalizeTld,
  buildFullDomain,
  stableHash,
} from "./normalize.js";

export {
  generateCandidates,
  filterDomains,
  sortDomainRows,
  type GenerateCandidatesInput,
  type GenerateCandidatesResult,
  type SortableDomainRow,
  type DomainSortMode,
} from "./combine.js";

export {
  buildPurchaseUrl,
  getDomainLabel,
  getDomainTld,
} from "./purchase-url.js";

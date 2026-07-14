import { describe, expect, it } from "vitest";
import {
  buildFullDomain,
  buildPurchaseUrl,
  dedupeCaseInsensitive,
  filterDomains,
  generateCandidates,
  getDomainLabel,
  getDomainTld,
  isValidDomainLabel,
  normalizeTld,
  normalizeWord,
  normalizeWords,
  parseWordInput,
  sortDomainRows,
} from "../src/index.js";

describe("parseWordInput", () => {
  it("parses line-separated input", () => {
    expect(parseWordInput("fluid\nframe\ngrowth")).toEqual([
      "fluid",
      "frame",
      "growth",
    ]);
  });

  it("parses comma-separated input", () => {
    expect(parseWordInput("fluid, frame, growth")).toEqual([
      "fluid",
      "frame",
      "growth",
    ]);
  });

  it("parses mixed paste lists", () => {
    expect(parseWordInput("fluid, clear\nbright")).toEqual([
      "fluid",
      "clear",
      "bright",
    ]);
  });

  it("deduplicates case-insensitively", () => {
    expect(parseWordInput("Fluid\nfluid\nFLUID")).toEqual(["Fluid"]);
  });
});

describe("normalizeWord", () => {
  it("lowercases and trims", () => {
    expect(normalizeWord("  Fluid  ")).toBe("fluid");
  });

  it("translates spaces into hyphens then collapses", () => {
    expect(normalizeWord("fluid frame")).toBe("fluid-frame");
  });

  it("removes unsupported punctuation", () => {
    expect(normalizeWord("fluid!")).toBe("fluid");
    expect(normalizeWord("clear@site")).toBe("clearsite");
  });

  it("rejects empty after cleaning", () => {
    expect(normalizeWord("!!!")).toBeNull();
  });

  it("does not silently invent alternate spellings", () => {
    expect(normalizeWord("frame")).toBe("frame");
  });
});

describe("normalizeWords / dedupe", () => {
  it("normalizes and dedupes", () => {
    expect(normalizeWords(["Fluid", "fluid", " Frame "])).toEqual([
      "fluid",
      "frame",
    ]);
  });

  it("dedupeCaseInsensitive keeps first casing", () => {
    expect(dedupeCaseInsensitive(["A", "a", "B"])).toEqual(["A", "B"]);
  });
});

describe("domain label validation", () => {
  it("accepts valid labels", () => {
    expect(isValidDomainLabel("fluidframe")).toBe(true);
    expect(isValidDomainLabel("fluid-frame")).toBe(true);
    expect(isValidDomainLabel("a")).toBe(true);
  });

  it("rejects leading/trailing hyphens", () => {
    expect(isValidDomainLabel("-fluid")).toBe(false);
    expect(isValidDomainLabel("fluid-")).toBe(false);
  });

  it("rejects invalid characters and empty", () => {
    expect(isValidDomainLabel("")).toBe(false);
    expect(isValidDomainLabel("fluid_frame")).toBe(false);
  });

  it("rejects labels over 63 chars", () => {
    expect(isValidDomainLabel("a".repeat(64))).toBe(false);
  });
});

describe("TLD and full domain", () => {
  it("normalizes TLDs", () => {
    expect(normalizeTld(".COM")).toBe("com");
    expect(normalizeTld("io")).toBe("io");
    expect(normalizeTld("-bad")).toBeNull();
  });

  it("builds full domains", () => {
    expect(buildFullDomain("fluidframe", "com")).toBe("fluidframe.com");
  });

  it("getDomainLabel / getDomainTld", () => {
    expect(getDomainLabel("fluidframe.com")).toBe("fluidframe");
    expect(getDomainTld("fluidframe.com")).toBe("com");
  });
});

describe("generateCandidates", () => {
  const groups = [
    {
      id: "1",
      words: ["fluid", "clear", "bright"],
      enabled: true,
    },
    {
      id: "2",
      words: ["frame", "site", "growth"],
      enabled: true,
    },
  ];

  it("generates current-order joined combinations", () => {
    const result = generateCandidates({
      groups,
      orderMode: "current",
      allowHyphens: false,
      tlds: ["com"],
    });
    expect(result.domains).toContain("fluidframe.com");
    expect(result.domains).toContain("fluidsite.com");
    expect(result.domains).toContain("fluidgrowth.com");
    expect(result.domains).toContain("clearframe.com");
    expect(result.domains).toContain("clearsite.com");
    expect(result.domains).toContain("cleargrowth.com");
    expect(result.domains).toContain("brightframe.com");
  });

  it("generates reverse order", () => {
    const result = generateCandidates({
      groups,
      orderMode: "reverse",
      allowHyphens: false,
      tlds: ["com"],
    });
    expect(result.domains).toContain("framefluid.com");
    expect(result.domains).not.toContain("fluidframe.com");
  });

  it("generates permutations", () => {
    const result = generateCandidates({
      groups,
      orderMode: "permutations",
      allowHyphens: false,
      tlds: ["com"],
    });
    expect(result.domains).toContain("fluidframe.com");
    expect(result.domains).toContain("framefluid.com");
  });

  it("generates hyphenated variants when allowed", () => {
    const result = generateCandidates({
      groups: [
        { id: "1", words: ["fluid"], enabled: true },
        { id: "2", words: ["frame"], enabled: true },
      ],
      orderMode: "current",
      allowHyphens: true,
      tlds: ["com"],
    });
    expect(result.domains).toContain("fluidframe.com");
    expect(result.domains).toContain("fluid-frame.com");
  });

  it("applies prefixes and suffixes", () => {
    const result = generateCandidates({
      groups: [
        { id: "1", words: ["fluid"], enabled: true },
        { id: "2", words: ["frame"], enabled: true },
      ],
      orderMode: "current",
      allowHyphens: false,
      prefixes: ["get"],
      suffixes: ["hq"],
      tlds: ["com"],
    });
    expect(result.domains).toContain("getfluidframe.com");
    expect(result.domains).toContain("fluidframehq.com");
  });

  it("expands TLDs", () => {
    const result = generateCandidates({
      groups: [
        { id: "1", words: ["fluid"], enabled: true },
        { id: "2", words: ["frame"], enabled: true },
      ],
      orderMode: "current",
      allowHyphens: false,
      tlds: ["com", "io"],
    });
    expect(result.domains).toContain("fluidframe.com");
    expect(result.domains).toContain("fluidframe.io");
  });

  it("respects candidate limits and reports capped", () => {
    const result = generateCandidates({
      groups: [
        {
          id: "1",
          words: ["a", "b", "c", "d", "e", "f", "g", "h"],
          enabled: true,
        },
        {
          id: "2",
          words: ["w", "x", "y", "z", "u", "v", "s", "t"],
          enabled: true,
        },
      ],
      orderMode: "current",
      allowHyphens: false,
      tlds: ["com", "net", "org", "co", "io"],
      maxCandidates: 10,
    });
    expect(result.domains).toHaveLength(10);
    expect(result.capped).toBe(true);
    expect(result.totalBeforeCap).toBeGreaterThan(10);
  });

  it("skips disabled groups", () => {
    const result = generateCandidates({
      groups: [
        { id: "1", words: ["fluid"], enabled: true },
        { id: "2", words: ["frame"], enabled: false },
        { id: "3", words: ["site"], enabled: true },
      ],
      orderMode: "current",
      allowHyphens: false,
      tlds: ["com"],
    });
    expect(result.domains).toContain("fluidsite.com");
    expect(result.domains).not.toContain("fluidframe.com");
  });

  it("filters by max label length", () => {
    const result = generateCandidates({
      groups: [
        { id: "1", words: ["fluid"], enabled: true },
        { id: "2", words: ["frame"], enabled: true },
      ],
      orderMode: "current",
      allowHyphens: false,
      tlds: ["com"],
      maxLabelLength: 5,
    });
    expect(result.domains).not.toContain("fluidframe.com");
  });
});

describe("filterDomains", () => {
  const domains = [
    "fluidframe.com",
    "clear-site.com",
    "brightgrowth.com",
    "getfluid.com",
  ];

  it("filters begins/ends/contains", () => {
    expect(filterDomains(domains, { beginsWith: "fluid" })).toEqual([
      "fluidframe.com",
    ]);
    expect(filterDomains(domains, { endsWith: "growth" })).toEqual([
      "brightgrowth.com",
    ]);
    expect(filterDomains(domains, { contains: "clear" })).toEqual([
      "clear-site.com",
    ]);
  });

  it("excludes hyphens and max length", () => {
    expect(filterDomains(domains, { excludeHyphens: true })).not.toContain(
      "clear-site.com",
    );
    expect(filterDomains(domains, { maxLength: 8 })).toEqual(["getfluid.com"]);
  });
});

describe("sortDomainRows", () => {
  const rows = [
    {
      domain: "zeta.com",
      available: false,
      isPremium: false,
      premiumRegistrationPrice: null,
    },
    {
      domain: "alpha.com",
      available: true,
      isPremium: false,
      premiumRegistrationPrice: null,
    },
    {
      domain: "mid.com",
      available: true,
      isPremium: true,
      premiumRegistrationPrice: 100,
    },
  ];

  it("sorts alphabetically", () => {
    expect(sortDomainRows(rows, "alpha").map((r) => r.domain)).toEqual([
      "alpha.com",
      "mid.com",
      "zeta.com",
    ]);
  });

  it("sorts shortest first", () => {
    expect(sortDomainRows(rows, "shortest").map((r) => r.domain)).toEqual([
      "mid.com",
      "zeta.com",
      "alpha.com",
    ]);
  });

  it("sorts available first", () => {
    expect(sortDomainRows(rows, "available_first").map((r) => r.domain)).toEqual(
      ["alpha.com", "mid.com", "zeta.com"],
    );
  });

  it("sorts by premium price", () => {
    const withPrices = [
      ...rows,
      {
        domain: "cheap.com",
        available: true,
        isPremium: true,
        premiumRegistrationPrice: 50,
      },
    ];
    expect(
      sortDomainRows(withPrices, "premium_price").map((r) => r.domain)[0],
    ).toBe("cheap.com");
  });
});

describe("buildPurchaseUrl", () => {
  it("inserts domain into template", () => {
    expect(
      buildPurchaseUrl(
        "fluidframe.com",
        "https://www.namecheap.com/domains/registration/results/?domain={domain}",
      ),
    ).toBe(
      "https://www.namecheap.com/domains/registration/results/?domain=fluidframe.com",
    );
  });

  it("uses fallback when template missing", () => {
    const url = buildPurchaseUrl("fluidframe.com", null);
    expect(url).toContain("fluidframe.com");
  });
});

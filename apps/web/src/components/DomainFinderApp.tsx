"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  filterDomains,
  generateCandidates,
  getDomainLabel,
  getDomainTld,
  parseWordInput,
  sortDomainRows,
} from "@forge/domain-core";
import type {
  AiSuggestResponse,
  CombinationOrderMode,
  DomainAvailabilityResult,
  WordGroup,
} from "@forge/shared-types";
import { AiSuggestResponseSchema } from "@forge/shared-types";
import { WordBuilder } from "@/components/WordBuilder";
import { CombinationControls } from "@/components/CombinationControls";
import { AiPanel } from "@/components/AiPanel";
import {
  ResultsFilters,
  type FilterState,
} from "@/components/ResultsFilters";
import { ResultsTable } from "@/components/ResultsTable";
import { DiagnosticsPanel } from "@/components/DiagnosticsPanel";
import { useLocalPersistence } from "@/lib/persistence";
import { toUiStatus, type ResultRow } from "@/lib/results";

function newId(): string {
  return `g-${Math.random().toString(36).slice(2, 9)}`;
}

const INITIAL_GROUPS: WordGroup[] = [
  { id: newId(), label: "Group 1", words: [], enabled: true },
  { id: newId(), label: "Group 2", words: [], enabled: true },
];

type PublicConfig = {
  appName: string;
  supportedTlds: string[];
  defaultTlds: string[];
  purchaseUrlTemplate: string;
  maxCandidatesDefault: number;
  aiSuggestionsEnabled: boolean;
  isDevelopment: boolean;
};

type Props = {
  config: PublicConfig;
};

export function DomainFinderApp({ config }: Props) {
  const {
    settings,
    hydrated,
    toggleFavorite,
    saveRecentGroups,
    updateSettings,
  } = useLocalPersistence();

  const [groups, setGroups] = useState<WordGroup[]>(INITIAL_GROUPS);
  const [orderMode, setOrderMode] = useState<CombinationOrderMode>("current");
  const [allowHyphens, setAllowHyphens] = useState(false);
  const [prefixes, setPrefixes] = useState("");
  const [suffixes, setSuffixes] = useState("");
  const [maxLabelLength, setMaxLabelLength] = useState(63);
  const [maxCandidates, setMaxCandidates] = useState(
    config.maxCandidatesDefault,
  );
  const [selectedTlds, setSelectedTlds] = useState<string[]>(
    config.defaultTlds,
  );
  const [candidates, setCandidates] = useState<string[]>([]);
  const [capped, setCapped] = useState(false);
  const [totalBeforeCap, setTotalBeforeCap] = useState(0);
  const [resultsByDomain, setResultsByDomain] = useState<
    Record<string, DomainAvailabilityResult>
  >({});
  const [checkingDomains, setCheckingDomains] = useState<Set<string>>(
    new Set(),
  );
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [lastSuccessfulCheck, setLastSuccessfulCheck] = useState<string | null>(
    null,
  );
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestResponse | null>(
    null,
  );
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<"mock" | "live" | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>({
    availableOnly: false,
    excludePremium: false,
    favoritesOnly: false,
    maxLength: "",
    beginsWith: "",
    endsWith: "",
    contains: "",
    excludeHyphens: false,
    sortMode: "alpha",
  });

  useEffect(() => {
    if (!hydrated) return;
    setOrderMode(settings.orderMode);
    setAllowHyphens(settings.allowHyphens);
    setPrefixes(settings.prefixes);
    setSuffixes(settings.suffixes);
    setMaxLabelLength(settings.maxLabelLength);
    setMaxCandidates(settings.maxCandidates);
    setSelectedTlds(
      settings.selectedTlds.length > 0
        ? settings.selectedTlds
        : config.defaultTlds,
    );
    if (settings.recentGroups[0]) {
      setGroups(settings.recentGroups[0]);
    }
    // Intentionally run once after hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const persistControls = useCallback((patch: Partial<typeof settings>) => {
    updateSettings(patch);
  }, [updateSettings]);

  const onGenerate = () => {
    const result = generateCandidates({
      groups,
      orderMode,
      allowHyphens,
      prefixes: parseWordInput(prefixes),
      suffixes: parseWordInput(suffixes),
      tlds: selectedTlds,
      maxCandidates,
      maxLabelLength,
    });
    setCandidates(result.domains);
    setCapped(result.capped);
    setTotalBeforeCap(result.totalBeforeCap);
    saveRecentGroups(groups);
    persistControls({
      orderMode,
      allowHyphens,
      prefixes,
      suffixes,
      maxLabelLength,
      maxCandidates,
      selectedTlds,
    });
  };

  const checkDomains = async (
    domains: string[],
    forceRefresh = false,
  ) => {
    if (domains.length === 0) return;
    setChecking(true);
    setCheckError(null);
    setCheckingDomains(new Set(domains));
    setStatusAnnouncement(`Checking ${domains.length} domains…`);

    try {
      // Chunk client requests to the web API max
      const chunkSize = 100;
      const merged: DomainAvailabilityResult[] = [];
      for (let i = 0; i < domains.length; i += chunkSize) {
        const chunk = domains.slice(i, i + chunkSize);
        const response = await fetch("/api/domains/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ domains: chunk, forceRefresh }),
        });
        const body = await response.json();
        if (!response.ok) {
          throw new Error(body?.error?.message ?? "Domain check failed.");
        }
        merged.push(...(body.results as DomainAvailabilityResult[]));
      }

      setResultsByDomain((prev) => {
        const next = { ...prev };
        for (const result of merged) {
          next[result.domain.toLowerCase()] = result;
        }
        return next;
      });
      const now = new Date().toISOString();
      setLastSuccessfulCheck(now);
      setStatusAnnouncement(
        `Finished checking ${merged.length} domains.`,
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Domain check failed.";
      setCheckError(message);
      setStatusAnnouncement(message);
    } finally {
      setChecking(false);
      setCheckingDomains(new Set());
    }
  };

  const onCheckAll = () => {
    void checkDomains(candidates, false);
  };

  const onRecheck = (domains: string[]) => {
    void checkDomains(domains, true);
  };

  const onSuggest = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const words = groups
        .filter((g) => g.enabled)
        .flatMap((g) => parseWordInput(g.words.join("\n")))
        .slice(0, 40);
      if (words.length === 0) {
        setAiError("Add some words before requesting suggestions.");
        return;
      }
      const response = await fetch("/api/ai/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error?.message ?? "AI request failed.");
      }
      const parsed = AiSuggestResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new Error("Unexpected AI response shape.");
      }
      setAiSuggestions(parsed.data);
      setAiMode(body.meta?.mode === "live" ? "live" : "mock");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI request failed.");
    } finally {
      setAiLoading(false);
    }
  };

  const addWordToGroup = (word: string) => {
    const targetId = selectedGroupId ?? groups.find((g) => g.enabled)?.id;
    if (!targetId) return;
    setGroups((prev) =>
      prev.map((g) =>
        g.id === targetId
          ? {
              ...g,
              words: [...g.words, word],
            }
          : g,
      ),
    );
  };

  const addBrandAsCandidate = (name: string) => {
    const label = name.toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!label) return;
    const tld = selectedTlds[0] ?? "com";
    const domain = `${label}.${tld}`;
    setCandidates((prev) =>
      prev.includes(domain) ? prev : [domain, ...prev],
    );
  };

  const toggleTld = (tld: string) => {
    setSelectedTlds((prev) => {
      const next = prev.includes(tld)
        ? prev.filter((t) => t !== tld)
        : [...prev, tld];
      const resolved = next.length > 0 ? next : ["com"];
      persistControls({ selectedTlds: resolved });
      return resolved;
    });
  };

  const rows: ResultRow[] = useMemo(() => {
    let domains = [...candidates];
    domains = filterDomains(domains, {
      beginsWith: filters.beginsWith,
      endsWith: filters.endsWith,
      contains: filters.contains,
      excludeHyphens: filters.excludeHyphens,
      maxLength:
        filters.maxLength === "" ? undefined : Number(filters.maxLength),
    });

    let mapped: ResultRow[] = domains.map((domain) => {
      const result = resultsByDomain[domain.toLowerCase()];
      const checkingThis = checkingDomains.has(domain);
      return {
        domain,
        label: getDomainLabel(domain),
        tld: getDomainTld(domain),
        length: getDomainLabel(domain).length,
        uiStatus: toUiStatus(result, checkingThis),
        result,
      };
    });

    if (filters.availableOnly) {
      mapped = mapped.filter(
        (r) => r.uiStatus === "available" || r.uiStatus === "premium",
      );
    }
    if (filters.excludePremium) {
      mapped = mapped.filter((r) => r.uiStatus !== "premium");
    }
    if (filters.favoritesOnly) {
      mapped = mapped.filter((r) =>
        settings.favorites.includes(r.domain.toLowerCase()),
      );
    }

    const sortable = mapped.map((r) => ({
      ...r,
      available: r.result?.available ?? null,
      isPremium: r.result?.isPremium ?? null,
      premiumRegistrationPrice: r.result?.premiumRegistrationPrice ?? null,
      status: r.uiStatus,
    }));

    return sortDomainRows(sortable, filters.sortMode);
  }, [
    candidates,
    resultsByDomain,
    checkingDomains,
    filters,
    settings.favorites,
  ]);

  return (
    <div className="relative z-[1] mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <header className="mb-8 animate-rise">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--tide)]">
          Fluid Frame
        </p>
        <h1 className="font-display mt-2 max-w-3xl text-4xl leading-tight text-ink sm:text-5xl">
          {config.appName}
        </h1>
        <p className="mt-3 max-w-2xl text-base text-ink-soft sm:text-lg">
          Combine word groups, optionally expand with AI ideas, then check
          availability through Namecheap — never through AI.
        </p>
      </header>

      <div className="grid gap-5">
        <WordBuilder groups={groups} onChange={setGroups} />

        <div className="surface p-3 sm:p-4">
          <label className="label" htmlFor="target-group">
            Add AI suggestions to group
          </label>
          <select
            id="target-group"
            className="field max-w-sm"
            value={selectedGroupId ?? groups[0]?.id ?? ""}
            onChange={(e) => setSelectedGroupId(e.target.value)}
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label || g.id}
              </option>
            ))}
          </select>
        </div>

        <CombinationControls
          orderMode={orderMode}
          allowHyphens={allowHyphens}
          prefixes={prefixes}
          suffixes={suffixes}
          maxLabelLength={maxLabelLength}
          maxCandidates={maxCandidates}
          selectedTlds={selectedTlds}
          supportedTlds={config.supportedTlds}
          candidateCount={candidates.length}
          onOrderMode={(mode) => {
            setOrderMode(mode);
            persistControls({ orderMode: mode });
          }}
          onAllowHyphens={(value) => {
            setAllowHyphens(value);
            persistControls({ allowHyphens: value });
          }}
          onPrefixes={(value) => {
            setPrefixes(value);
            persistControls({ prefixes: value });
          }}
          onSuffixes={(value) => {
            setSuffixes(value);
            persistControls({ suffixes: value });
          }}
          onMaxLabelLength={(value) => {
            setMaxLabelLength(value);
            persistControls({ maxLabelLength: value });
          }}
          onMaxCandidates={(value) => {
            setMaxCandidates(value);
            persistControls({ maxCandidates: value });
          }}
          onToggleTld={toggleTld}
          onGenerate={onGenerate}
          onCheck={onCheckAll}
          checking={checking}
          hasCandidates={candidates.length > 0}
        />

        {capped && (
          <p className="text-sm text-[var(--coral)]" role="status">
            Candidate list capped at {maxCandidates} (generated{" "}
            {totalBeforeCap} before limit). Raise the limit if needed.
          </p>
        )}

        {checkError && (
          <p className="text-sm text-[var(--coral)]" role="alert">
            {checkError}
          </p>
        )}

        <AiPanel
          enabled={config.aiSuggestionsEnabled}
          loading={aiLoading}
          suggestions={aiSuggestions}
          error={aiError}
          mode={aiMode}
          onSuggest={() => void onSuggest()}
          onAddWord={addWordToGroup}
          onAddBrand={addBrandAsCandidate}
        />

        <ResultsFilters filters={filters} onChange={setFilters} />

        <ResultsTable
          rows={rows}
          favorites={settings.favorites}
          purchaseUrlTemplate={config.purchaseUrlTemplate}
          isDev={config.isDevelopment}
          onToggleFavorite={toggleFavorite}
          onRecheck={onRecheck}
        />

        {config.isDevelopment && (
          <DiagnosticsPanel lastSuccessfulCheck={lastSuccessfulCheck} />
        )}
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>
    </div>
  );
}

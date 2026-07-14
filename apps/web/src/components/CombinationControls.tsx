"use client";

import type { CombinationOrderMode } from "@forge/shared-types";

type Props = {
  orderMode: CombinationOrderMode;
  allowHyphens: boolean;
  prefixes: string;
  suffixes: string;
  maxLabelLength: number;
  maxCandidates: number;
  selectedTlds: string[];
  supportedTlds: string[];
  candidateCount: number;
  onOrderMode: (mode: CombinationOrderMode) => void;
  onAllowHyphens: (value: boolean) => void;
  onPrefixes: (value: string) => void;
  onSuffixes: (value: string) => void;
  onMaxLabelLength: (value: number) => void;
  onMaxCandidates: (value: number) => void;
  onToggleTld: (tld: string) => void;
  onGenerate: () => void;
  onCheck: () => void;
  checking: boolean;
  hasCandidates: boolean;
};

export function CombinationControls(props: Props) {
  return (
    <section
      className="surface p-4 sm:p-5 animate-rise animate-rise-delay-1"
      aria-labelledby="combo-heading"
    >
      <h2 id="combo-heading" className="font-display text-2xl text-ink">
        Combinations
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Deterministic name building — no AI involved in generation.
      </p>

      <fieldset className="mt-4">
        <legend className="label">Group order</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["current", "Current order"],
              ["reverse", "Reverse order"],
              ["permutations", "All permutations"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`chip ${props.orderMode === value ? "chip-active" : ""}`}
              onClick={() => props.onOrderMode(value)}
              aria-pressed={props.orderMode === value}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={props.allowHyphens}
            onChange={(e) => props.onAllowHyphens(e.target.checked)}
          />
          Also generate hyphenated names
        </label>

        <div>
          <label className="label" htmlFor="max-label-length">
            Max domain length (label)
          </label>
          <input
            id="max-label-length"
            className="field"
            type="number"
            min={3}
            max={63}
            value={props.maxLabelLength}
            onChange={(e) =>
              props.onMaxLabelLength(
                Math.min(63, Math.max(3, Number(e.target.value) || 63)),
              )
            }
          />
        </div>

        <div>
          <label className="label" htmlFor="prefixes">
            Optional prefixes (comma or line separated)
          </label>
          <input
            id="prefixes"
            className="field"
            value={props.prefixes}
            onChange={(e) => props.onPrefixes(e.target.value)}
            placeholder="get, try, my"
          />
        </div>

        <div>
          <label className="label" htmlFor="suffixes">
            Optional suffixes
          </label>
          <input
            id="suffixes"
            className="field"
            value={props.suffixes}
            onChange={(e) => props.onSuffixes(e.target.value)}
            placeholder="hq, lab, app"
          />
        </div>

        <div>
          <label className="label" htmlFor="max-candidates">
            Candidate limit
          </label>
          <input
            id="max-candidates"
            className="field"
            type="number"
            min={10}
            max={5000}
            value={props.maxCandidates}
            onChange={(e) =>
              props.onMaxCandidates(
                Math.min(5000, Math.max(10, Number(e.target.value) || 500)),
              )
            }
          />
        </div>
      </div>

      <fieldset className="mt-4">
        <legend className="label">TLDs</legend>
        <div className="flex flex-wrap gap-2">
          {props.supportedTlds.map((tld) => {
            const active = props.selectedTlds.includes(tld);
            return (
              <button
                key={tld}
                type="button"
                className={`chip ${active ? "chip-active" : ""}`}
                onClick={() => props.onToggleTld(tld)}
                aria-pressed={active}
              >
                .{tld}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={props.onGenerate}>
          Generate names
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={props.onCheck}
          disabled={!props.hasCandidates || props.checking}
        >
          {props.checking ? "Checking…" : "Check availability"}
        </button>
        <p className="text-sm text-ink-soft" aria-live="polite">
          {props.candidateCount} candidate
          {props.candidateCount === 1 ? "" : "s"} ready
        </p>
      </div>
    </section>
  );
}

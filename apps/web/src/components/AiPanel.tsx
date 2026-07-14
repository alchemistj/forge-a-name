"use client";

import type { AiSuggestResponse } from "@forge/shared-types";

type Props = {
  enabled: boolean;
  loading: boolean;
  suggestions: AiSuggestResponse | null;
  error: string | null;
  mode: "mock" | "live" | null;
  onSuggest: () => void;
  onAddWord: (word: string) => void;
  onAddBrand: (name: string) => void;
};

export function AiPanel({
  enabled,
  loading,
  suggestions,
  error,
  mode,
  onSuggest,
  onAddWord,
  onAddBrand,
}: Props) {
  return (
    <section
      className="surface p-4 sm:p-5 animate-rise animate-rise-delay-2"
      aria-labelledby="ai-heading"
    >
      <h2 id="ai-heading" className="font-display text-2xl text-ink">
        AI word ideas
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        AI suggests related words and brand directions only. It never verifies
        domain availability — Namecheap does.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onSuggest}
          disabled={!enabled || loading}
        >
          {loading ? "Suggesting…" : "Suggest related words"}
        </button>
        {!enabled && (
          <p className="text-sm text-ink-soft">
            AI suggestions are disabled in this environment.
          </p>
        )}
        {mode && (
          <span className="text-xs uppercase tracking-wide text-ink-soft">
            {mode === "mock" ? "Mock AI" : "Live AI"}
          </span>
        )}
      </div>

      {error && (
        <p className="mt-3 text-sm text-[var(--coral)]" role="alert">
          {error}
        </p>
      )}

      {suggestions && (
        <div className="mt-4 grid gap-4">
          {suggestions.relatedWords.map((item) => (
            <div key={item.word}>
              <p className="label">Related to “{item.word}”</p>
              <div className="flex flex-wrap gap-2">
                {item.suggestions.map((word) => (
                  <button
                    key={`${item.word}-${word}`}
                    type="button"
                    className="chip"
                    onClick={() => onAddWord(word)}
                  >
                    + {word}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {(suggestions.prefixes?.length ?? 0) > 0 && (
            <div>
              <p className="label">Prefixes</p>
              <div className="flex flex-wrap gap-2">
                {suggestions.prefixes!.map((word) => (
                  <button
                    key={`p-${word}`}
                    type="button"
                    className="chip"
                    onClick={() => onAddWord(word)}
                  >
                    + {word}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(suggestions.suffixes?.length ?? 0) > 0 && (
            <div>
              <p className="label">Suffixes</p>
              <div className="flex flex-wrap gap-2">
                {suggestions.suffixes!.map((word) => (
                  <button
                    key={`s-${word}`}
                    type="button"
                    className="chip"
                    onClick={() => onAddWord(word)}
                  >
                    + {word}
                  </button>
                ))}
              </div>
            </div>
          )}

          {suggestions.brandIdeas.length > 0 && (
            <div>
              <p className="label">Brand ideas</p>
              <ul className="grid gap-2">
                {suggestions.brandIdeas.map((idea) => (
                  <li
                    key={idea.name}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-[12px] border border-[var(--line)] bg-white/70 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold">{idea.name}</p>
                      <p className="text-sm text-ink-soft">{idea.reason}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary px-3 py-1 text-sm"
                      onClick={() => onAddBrand(idea.name)}
                    >
                      Add as candidate
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

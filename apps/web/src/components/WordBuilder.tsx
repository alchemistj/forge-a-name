"use client";

import type { WordGroup } from "@forge/shared-types";

type Props = {
  groups: WordGroup[];
  onChange: (groups: WordGroup[]) => void;
};

function newId(): string {
  return `g-${Math.random().toString(36).slice(2, 9)}`;
}

export function WordBuilder({ groups, onChange }: Props) {
  const updateGroup = (id: string, patch: Partial<WordGroup>) => {
    onChange(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const move = (index: number, direction: -1 | 1) => {
    const next = [...groups];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const tmp = next[index]!;
    next[index] = next[target]!;
    next[target] = tmp;
    onChange(next);
  };

  const addGroup = () => {
    if (groups.length >= 5) return;
    onChange([
      ...groups,
      {
        id: newId(),
        label: `Group ${groups.length + 1}`,
        words: [],
        enabled: true,
      },
    ]);
  };

  const removeGroup = (id: string) => {
    if (groups.length <= 2) return;
    onChange(groups.filter((g) => g.id !== id));
  };

  const loadExample = () => {
    onChange([
      {
        id: newId(),
        label: "Descriptors",
        words: ["fluid", "clear", "bright"],
        enabled: true,
      },
      {
        id: newId(),
        label: "Nouns",
        words: ["frame", "site", "growth"],
        enabled: true,
      },
    ]);
  };

  const clearAll = () => {
    onChange(
      groups.map((g, i) => ({
        ...g,
        words: [],
        label: `Group ${i + 1}`,
        enabled: true,
      })),
    );
  };

  return (
    <section className="surface p-4 sm:p-5 animate-rise" aria-labelledby="word-builder-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="word-builder-heading" className="font-display text-2xl text-ink">
            Word groups
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Two to five groups. One word per line or comma-separated.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary" onClick={loadExample}>
            Load example
          </button>
          <button type="button" className="btn btn-ghost" onClick={clearAll}>
            Clear all
          </button>
        </div>
      </div>

      <div className="grid gap-3">
        {groups.map((group, index) => (
          <article
            key={group.id}
            className="rounded-[12px] border border-[var(--line)] bg-white/80 p-3 sm:p-4"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`label-${group.id}`}>
                Group label
              </label>
              <input
                id={`label-${group.id}`}
                className="field max-w-[10rem] py-1.5 text-sm font-semibold"
                value={group.label ?? ""}
                onChange={(e) => updateGroup(group.id, { label: e.target.value })}
                placeholder={`Group ${index + 1}`}
              />
              <label className="ml-auto flex items-center gap-2 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={group.enabled}
                  onChange={(e) =>
                    updateGroup(group.id, { enabled: e.target.checked })
                  }
                />
                Enabled
              </label>
              <button
                type="button"
                className="btn btn-ghost px-2 py-1 text-sm"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Move group ${index + 1} up`}
              >
                ↑
              </button>
              <button
                type="button"
                className="btn btn-ghost px-2 py-1 text-sm"
                onClick={() => move(index, 1)}
                disabled={index === groups.length - 1}
                aria-label={`Move group ${index + 1} down`}
              >
                ↓
              </button>
              <button
                type="button"
                className="btn btn-ghost px-2 py-1 text-sm"
                onClick={() => removeGroup(group.id)}
                disabled={groups.length <= 2}
                aria-label={`Delete group ${index + 1}`}
              >
                Delete
              </button>
            </div>
            <label className="label" htmlFor={`words-${group.id}`}>
              Words
            </label>
            <textarea
              id={`words-${group.id}`}
              className="field min-h-[7rem] resize-y font-mono text-sm"
              value={group.words.join("\n")}
              onChange={(e) =>
                updateGroup(group.id, {
                  words: e.target.value.split(/\n/),
                })
              }
              placeholder={"fluid\nclear\nbright"}
              spellCheck={false}
            />
          </article>
        ))}
      </div>

      <div className="mt-3">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={addGroup}
          disabled={groups.length >= 5}
        >
          Add group
        </button>
      </div>
    </section>
  );
}

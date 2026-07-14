"use client";

import type { DomainSortMode } from "@forge/domain-core";

export type FilterState = {
  availableOnly: boolean;
  excludePremium: boolean;
  favoritesOnly: boolean;
  maxLength: number | "";
  beginsWith: string;
  endsWith: string;
  contains: string;
  excludeHyphens: boolean;
  sortMode: DomainSortMode;
};

type Props = {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
};

export function ResultsFilters({ filters, onChange }: Props) {
  const patch = (partial: Partial<FilterState>) =>
    onChange({ ...filters, ...partial });

  return (
    <section
      className="surface p-4 sm:p-5"
      aria-labelledby="filters-heading"
    >
      <h2 id="filters-heading" className="font-display text-xl text-ink">
        Filter & sort
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.availableOnly}
            onChange={(e) => patch({ availableOnly: e.target.checked })}
          />
          Available only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.excludePremium}
            onChange={(e) => patch({ excludePremium: e.target.checked })}
          />
          Exclude premium
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.favoritesOnly}
            onChange={(e) => patch({ favoritesOnly: e.target.checked })}
          />
          Favorites only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.excludeHyphens}
            onChange={(e) => patch({ excludeHyphens: e.target.checked })}
          />
          Exclude hyphens
        </label>

        <div>
          <label className="label" htmlFor="begins-with">
            Begins with
          </label>
          <input
            id="begins-with"
            className="field"
            value={filters.beginsWith}
            onChange={(e) => patch({ beginsWith: e.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="ends-with">
            Ends with
          </label>
          <input
            id="ends-with"
            className="field"
            value={filters.endsWith}
            onChange={(e) => patch({ endsWith: e.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="contains">
            Contains
          </label>
          <input
            id="contains"
            className="field"
            value={filters.contains}
            onChange={(e) => patch({ contains: e.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="filter-max-length">
            Maximum length
          </label>
          <input
            id="filter-max-length"
            className="field"
            type="number"
            min={1}
            max={63}
            value={filters.maxLength}
            onChange={(e) =>
              patch({
                maxLength: e.target.value === "" ? "" : Number(e.target.value),
              })
            }
          />
        </div>
        <div>
          <label className="label" htmlFor="sort-mode">
            Sort
          </label>
          <select
            id="sort-mode"
            className="field"
            value={filters.sortMode}
            onChange={(e) =>
              patch({ sortMode: e.target.value as FilterState["sortMode"] })
            }
          >
            <option value="alpha">Alphabetically</option>
            <option value="shortest">Shortest first</option>
            <option value="available_first">Available first</option>
            <option value="premium_price">Premium price</option>
          </select>
        </div>
      </div>
    </section>
  );
}

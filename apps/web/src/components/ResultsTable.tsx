"use client";

import { useMemo, useState } from "react";
import { buildPurchaseUrl } from "@forge/domain-core";
import type { ResultRow } from "@/lib/results";
import { formatPrice, statusLabel } from "@/lib/results";

type Props = {
  rows: ResultRow[];
  favorites: string[];
  purchaseUrlTemplate: string;
  isDev: boolean;
  onToggleFavorite: (domain: string) => void;
  onRecheck: (domains: string[]) => void;
  pageSize?: number;
};

export function ResultsTable({
  rows,
  favorites,
  purchaseUrlTemplate,
  isDev,
  onToggleFavorite,
  onRecheck,
  pageSize = 50,
}: Props) {
  const [page, setPage] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = useMemo(
    () =>
      rows.slice(currentPage * pageSize, currentPage * pageSize + pageSize),
    [rows, currentPage, pageSize],
  );

  const copyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopied(domain);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <section
      className="surface overflow-hidden animate-rise animate-rise-delay-3"
      aria-labelledby="results-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--line)] px-4 py-4 sm:px-5">
        <div>
          <h2 id="results-heading" className="font-display text-2xl text-ink">
            Results
          </h2>
          <p className="mt-1 text-sm text-ink-soft" aria-live="polite">
            Showing {visible.length} of {rows.length}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-white/60 text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-4 py-3 font-semibold">Domain</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Len</th>
              <th className="px-4 py-3 font-semibold">Pricing</th>
              <th className="px-4 py-3 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-ink-soft"
                >
                  Generate combinations to see candidates here.
                </td>
              </tr>
            )}
            {visible.map((row) => {
              const fav = favorites.includes(row.domain.toLowerCase());
              const purchaseUrl =
                row.uiStatus === "available" || row.uiStatus === "premium"
                  ? buildPurchaseUrl(row.domain, purchaseUrlTemplate)
                  : null;
              const reg = formatPrice(
                row.result?.premiumRegistrationPrice,
                row.result?.currency,
              );
              const renew = formatPrice(
                row.result?.premiumRenewalPrice,
                row.result?.currency,
              );
              const isMock = row.result?.source === "mock";

              return (
                <tr
                  key={row.domain}
                  className="border-t border-[var(--line)] hover:bg-white/50"
                >
                  <td className="px-4 py-3 align-top">
                    <div className="font-semibold tracking-tight">
                      {row.domain}
                    </div>
                    <div className="text-xs text-ink-soft">.{row.tld}</div>
                    {isDev && isMock && (
                      <div className="mt-1 text-xs text-[var(--coral)]">
                        Test data
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span
                      className="status-pill"
                      data-status={row.uiStatus}
                    >
                      {row.uiStatus === "checking" && (
                        <span className="checking-dot" aria-hidden />
                      )}
                      {statusLabel(row.uiStatus)}
                    </span>
                    {row.result?.checkedAt && (
                      <div className="mt-1 text-xs text-ink-soft">
                        Checked{" "}
                        {new Date(row.result.checkedAt).toLocaleString()}
                        {row.result.source === "cache" ? " (cache)" : ""}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top tabular-nums">
                    {row.length}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {row.uiStatus === "premium" ? (
                      <div className="text-xs leading-relaxed">
                        {reg && <div>Reg: {reg}</div>}
                        {renew && <div>Renew: {renew}</div>}
                        {!reg && !renew && (
                          <div className="text-ink-soft">Premium (no price)</div>
                        )}
                        {row.result?.icannFee != null &&
                          row.result.icannFee > 0 && (
                            <div className="text-ink-soft">
                              ICANN:{" "}
                              {formatPrice(
                                row.result.icannFee,
                                row.result.currency,
                              )}
                            </div>
                          )}
                      </div>
                    ) : (
                      <span className="text-ink-soft">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        className="btn btn-ghost px-2 py-1 text-xs"
                        onClick={() => onToggleFavorite(row.domain)}
                        aria-pressed={fav}
                        aria-label={
                          fav
                            ? `Remove ${row.domain} from favorites`
                            : `Favorite ${row.domain}`
                        }
                      >
                        {fav ? "★" : "☆"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost px-2 py-1 text-xs"
                        onClick={() => copyDomain(row.domain)}
                        aria-label={`Copy ${row.domain}`}
                      >
                        {copied === row.domain ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost px-2 py-1 text-xs"
                        onClick={() => onRecheck([row.domain])}
                        aria-label={`Recheck ${row.domain}`}
                      >
                        Recheck
                      </button>
                      {purchaseUrl ? (
                        <a
                          className="btn btn-secondary px-2 py-1 text-xs"
                          href={purchaseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open at Namecheap
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary px-2 py-1 text-xs"
                          disabled
                          title="Available only after a successful availability check"
                        >
                          Open at Namecheap
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-3">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={currentPage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </button>
          <p className="text-sm text-ink-soft">
            Page {currentPage + 1} of {pageCount}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={currentPage >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

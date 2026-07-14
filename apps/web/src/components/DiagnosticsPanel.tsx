"use client";

import { useEffect, useState } from "react";

type Diagnostics = {
  appName: string;
  buildVersion: string;
  domainMode?: string;
  domainCheckModeSetting?: string;
  proxyConfigured?: boolean;
  aiMode?: string;
  aiModeSetting?: string;
  aiSuggestionsEnabled?: boolean;
  openaiConfigured?: boolean;
};

type Props = {
  lastSuccessfulCheck: string | null;
};

export function DiagnosticsPanel({ lastSuccessfulCheck }: Props) {
  const [data, setData] = useState<Diagnostics | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/diagnostics")
      .then((r) => r.json())
      .then((json: Diagnostics) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data || data.domainMode == null) {
    // Production response has no domainMode — hide panel
    return null;
  }

  return (
    <aside
      className="surface p-4 text-sm animate-rise"
      aria-label="Integration status"
    >
      <h2 className="font-display text-lg">Integration status</h2>
      <p className="mt-1 text-ink-soft">Development diagnostics only.</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-ink-soft">Domain mode</dt>
          <dd className="font-semibold capitalize">{data.domainMode}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">AI mode</dt>
          <dd className="font-semibold capitalize">{data.aiMode}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Proxy</dt>
          <dd className="font-semibold">
            {data.proxyConfigured ? "Configured" : "Not configured"}
          </dd>
        </div>
        <div>
          <dt className="text-ink-soft">Build</dt>
          <dd className="font-semibold">{data.buildVersion}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-ink-soft">Last successful domain check</dt>
          <dd className="font-semibold">
            {lastSuccessfulCheck
              ? new Date(lastSuccessfulCheck).toLocaleString()
              : "None yet"}
          </dd>
        </div>
      </dl>
    </aside>
  );
}

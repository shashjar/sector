import { useEffect, useState } from "react";

import type { Taf } from "@/lib/taf";
import { reportAge } from "@/lib/reportAge";
import { retryAfterMs } from "@/lib/trafficRetry";

const utc = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", hourCycle: "h23", hour: "2-digit", minute: "2-digit",
});

function Forecast({ forecast, now }: { forecast: Taf; now: number }) {
  const periods = forecast.periods.filter((p) => p.to > now);
  return (
    <div className="tnum text-xs">
      <p className="text-text-dim">Issued {utc.format(forecast.issuedAt)} UTC · {reportAge(forecast.issuedAt, now)}</p>
      <p className="mt-1">Valid {utc.format(forecast.validFrom)} – {utc.format(forecast.validTo)} UTC</p>
      <code className="my-2 block select-text rounded border border-border bg-bg p-2 leading-relaxed wrap-anywhere">
        {forecast.raw}
      </code>
      {periods.length > 0 && (
        <>
          <p className="my-2 text-text-dim">
            Times in UTC · winds true · heights AGL. Temporary and probability groups show changes only.
          </p>
          <ol>
            {periods.map(({ from, to, label, conditions }, index) => (
              <li className="border-t border-border py-2" key={index}>
                <div className="flex flex-wrap justify-between gap-x-2">
                  <strong className="font-medium text-accent-bright">{label}</strong>
                  <span className="text-text-dim">{utc.format(from)} – {utc.format(to)}</span>
                </div>
                <p className="mt-1">{conditions}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

type Result = {
  forecast?: Taf | null;
  error?: string;
  refreshAt: number;
};

// Keep the provider cooldown across closing the panel and switching stations.
let cooldownUntil = 0;
async function requestForecast(station: string, signal: AbortSignal): Promise<Result> {
  const limited = () => ({ error: "Forecast rate limited. Retrying after cooldown.", refreshAt: cooldownUntil });
  if (Date.now() < cooldownUntil) return limited();
  const response = await fetch(`/api/wx/taf?station=${station}`, { signal });
  if (response.status === 429) {
    cooldownUntil = Date.now() + retryAfterMs(response.headers.get("retry-after"), 120_000);
    return limited();
  }
  if (!response.ok) throw new Error("Forecast unavailable");
  const { forecast } = await response.json() as { forecast: Taf | null };
  const now = Date.now();
  if (forecast && (forecast.station !== station || forecast.validTo <= now)) throw new Error("Invalid TAF");
  return { forecast, refreshAt: Math.min(now + 300_000, forecast?.validTo ?? Infinity) };
}

export function TafPanel({ station, now, active }: { station: string; now: number; active: boolean }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  // The weather clock advances every 30s and immediately on returning to a tab.
  const due = !result || now >= result.refreshAt;
  useEffect(() => {
    if (!active || !open || !due) return;
    const controller = new AbortController();
    const { signal } = controller;
    function load() {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", load);
      void requestForecast(station, signal).then(
        (result) => { if (!signal.aborted) setResult(result); },
        () => {
          if (!signal.aborted) setResult({
            error: "Forecast service unavailable. Retrying in one minute.", refreshAt: Date.now() + 60_000,
          });
        },
      );
    }
    document.addEventListener("visibilitychange", load);
    load();
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", load);
    };
  }, [active, open, station, due]);

  return (
    <details className="mt-2 border-t border-border pt-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer py-1.5 text-sm font-medium marker:text-accent-bright">
        TAF forecast
        <span className="ml-2 font-mono text-xs font-normal text-text-dim">{station}</span>
      </summary>
      {!due && result?.forecast ? (
        <Forecast forecast={result.forecast} now={now} />
      ) : (
        <p role="status" className="text-xs text-text-dim">
          {due ? "Loading forecast…" : result?.error ?? `No TAF available for ${station}.`}
        </p>
      )}
    </details>
  );
}

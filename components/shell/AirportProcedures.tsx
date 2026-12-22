"use client";

import { useEffect, useState } from "react";

import { useNow } from "@/components/useNow";
import { briefingLinks } from "@/lib/briefingLinks";
import { cycleAge } from "@/lib/chartAge";
import {
  activeCycle, chartUrl, loadCharts, procedureSearch, type AirportCharts, type Chart, type ProcedureCycle,
} from "@/lib/procedures";

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function ChartLink({ cycle, chart }: { cycle: ProcedureCycle; chart: Chart }) {
  const name = chart[0].replace(/^AIRPORT DIAGRAM/, "Airport diagram");
  return (
    <a
      href={chartUrl(cycle, chart)}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-8 items-center justify-between gap-2 rounded border border-border px-2 py-1.5 text-xs text-text hover:border-border-strong hover:bg-surface-2"
    >
      <span>{name}</span>
      <span className="shrink-0 font-mono text-[0.68rem] text-accent-bright">PDF ↗</span>
    </a>
  );
}

function ChartList({ ident, cycle, now }: { ident: string; cycle?: ProcedureCycle; now: number }) {
  const [charts, setCharts] = useState<AirportCharts | null | "failed">();
  const [attempt, retry] = useState(0);

  useEffect(() => {
    if (!cycle) return;
    let active = true;
    loadCharts(cycle, ident).then(
      (result) => { if (active) setCharts(result); },
      () => { if (active) setCharts("failed"); },
    );
    return () => { active = false; };
  }, [cycle, ident, attempt]);

  return (
    <section aria-label="FAA charts" className="border-t border-border px-3 py-2.5 text-xs text-text-dim">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="label">FAA charts</h3>
        <a
          className="underline underline-offset-2 hover:text-text"
          href={procedureSearch(cycle, charts && charts !== "failed" ? charts.faa : undefined)}
          target="_blank"
          rel="noreferrer"
        >
          FAA search ↗
        </a>
      </div>
      {!cycle ? (
        <p>Check FAA search for current charts. This index is outside its effective dates.</p>
      ) : charts === undefined ? (
        <p role="status">Loading chart links…</p>
      ) : charts === "failed" ? (
        <p role="status">
          Chart index unavailable.{" "}
          <button
            className="text-text underline underline-offset-2"
            onClick={() => { setCharts(undefined); retry((n) => n + 1); }}
          >
            Retry
          </button>
        </p>
      ) : !charts ? (
        <p>No diagram or approaches in this index.</p>
      ) : (
        <>
          <div className="grid gap-1">
            {charts.diagrams.map((chart) => <ChartLink key={chart[1]} cycle={cycle} chart={chart} />)}
            {charts.approaches.length > 0 && (
              <details>
                <summary className="cursor-pointer rounded py-2 text-text hover:text-accent-bright">
                  Approaches ({charts.approaches.length})
                </summary>
                <div className="grid gap-1">
                  {charts.approaches.map((chart) => <ChartLink key={chart[1]} cycle={cycle} chart={chart} />)}
                </div>
              </details>
            )}
          </div>
          <div className="mt-2 space-y-0.5 text-xs leading-relaxed">
            <a className="underline underline-offset-2 hover:text-text" href={briefingLinks.dtpp} target="_blank" rel="noreferrer">
              FAA d-TPP · {cycle.cycle}
            </a>
            <p>From <time dateTime={cycle.start}>{date.format(Date.parse(cycle.start))} at {cycle.start.slice(11, 16)} UTC</time></p>
            <p>Until <time dateTime={cycle.end}>{date.format(Date.parse(cycle.end))} at {cycle.end.slice(11, 16)} UTC</time></p>
            <p>{cycleAge(Date.parse(cycle.start), Date.parse(cycle.end), now)}</p>
            <p>Individual chart revisions vary.{" "}
              <a className="underline underline-offset-2 hover:text-text" href={briefingLinks.alerts} target="_blank" rel="noreferrer">Chart alerts ↗</a>
            </p>
          </div>
        </>
      )}
    </section>
  );
}

export function AirportProcedures({ ident }: { ident: string }) {
  const now = useNow(1000);
  const cycle = activeCycle(now);
  // A change in airport or effective cycle must remove the old links immediately.
  return now ? <ChartList key={`${ident}-${cycle?.cycle}`} cycle={cycle} ident={ident} now={now} /> : null;
}

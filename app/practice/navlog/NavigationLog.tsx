"use client";

import Link from "next/link";
import { useState } from "react";
import { blankLeg, example, removeLeg, totals, type Leg } from "./entry";
import { decimal } from "./format";
import { LegEditor, secondary } from "./LegEditor";
import { RouteLog } from "./RouteLog";

const source = "https://www.faa.gov/sites/faa.gov/files/18_phak_ch16.pdf";

function Guidance() {
  return (
    <section aria-label="Assumptions and references" className="mt-5 space-y-3 text-[0.8125rem] leading-relaxed text-text-dim">
      <h2 className="text-sm font-medium text-text">Practice assumptions</h2>
      <p>Assume straight, level cruise with steady wind, true airspeed and fuel flow. The model uses true north, with a correction of at most 90° either side. It omits variation and compass deviation.</p>
      <p>Fuel covers these legs only. It excludes start, taxi, climb, descent and reserves. Use your instructor and aircraft handbook for flight planning.</p>
      <p className="border-t border-border pt-3">FAA Pilot’s Handbook of Aeronautical Knowledge · FAA-H-8083-25C</p>
      <div className="flex flex-wrap gap-x-4">
        <a className="underline underline-offset-4 hover:text-text" target="_blank" rel="noreferrer" href={source + "#page=13"}>Wind triangle ↗</a>
        <a className="underline underline-offset-4 hover:text-text" target="_blank" rel="noreferrer" href={source + "#page=11"}>Time and fuel ↗</a>
      </div>
    </section>
  );
}

function CruiseTotals({ legs }: { legs: Leg[] }) {
  const total = totals(legs);
  if (!total) return <p className="mt-4 text-xs leading-relaxed text-text-dim">Cruise totals appear after you check every leg with a reachable course.</p>;
  return (
    <section aria-label="Cruise totals" className="mt-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-sm font-medium text-[#edf3f8]">Cruise totals</h3>
        <span className="tnum text-sm">{decimal(total.distanceNm)} NM</span>
      </div>
      <table className="tnum mt-2 w-full table-fixed text-right text-xs wrap-anywhere">
        <thead className="text-text-dim">
          <tr><td /><th scope="col" className="py-1 font-normal">Minutes</th><th scope="col" className="font-normal">US gal</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row" className="py-1 text-left font-normal">Yours</th><td>{decimal(total.enteredMinutes)}</td><td>{decimal(total.enteredFuel, 2)}</td></tr>
          <tr className="text-accent-bright"><th scope="row" className="py-1 text-left font-normal">Calculated</th><td>{decimal(total.minutes)}</td><td>{decimal(total.fuelGal, 2)}</td></tr>
        </tbody>
      </table>
      <p className="mt-2 text-xs leading-relaxed text-text-dim">Calculated from unrounded values. No fuel reserves included.</p>
      {legs.length > 1 && (
        <button className="mt-1 min-h-10 text-sm text-accent-bright hover:underline" onClick={() => {
          const section = document.getElementById("route-log");
          section?.focus({ preventScroll: true });
          section?.scrollIntoView({ block: "start" });
        }}>Review full log ↓</button>
      )}
    </section>
  );
}

function title(start: string, legs: Leg[], i: number) {
  const from = i === 0 ? start.trim() || "Start" : legs[i - 1].to.trim() || `Point ${i}`;
  return `${from} → ${legs[i].to.trim() || `Point ${i + 1}`}`;
}

export function NavigationLog() {
  const [start, setStart] = useState("");
  const [legs, setLegs] = useState<Leg[]>(() => [blankLeg()]);
  const [index, setIndex] = useState(0);
  const checks = legs.flatMap(({ review }) => review?.kind === "checked" ? [review] : []);
  const dirty = !!start || legs.length > 1 || !!legs[0].to || Object.values(legs[0].entry).some(Boolean);

  function select(i: number, compare = false) {
    setIndex(i);
    requestAnimationFrame(() => {
      // Keep the active leg visible inside the bounded route list on long logs.
      document.querySelector('#route-legs [aria-current="step"]')?.scrollIntoView({ block: "nearest" });
      const target = document.getElementById(compare ? "leg-result" : "leg-title");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }

  function replace(withExample: boolean) {
    if (dirty && !window.confirm(`Replace all legs and answers with ${withExample ? "the FAA example" : "a blank log"}?`)) return;
    setStart(withExample ? "Point A" : "");
    setLegs([withExample ? example : blankLeg()]);
    select(0);
  }

  function add() {
    setLegs([...legs, blankLeg(legs[legs.length - 1])]);
    select(legs.length);
  }

  function remove() {
    const warning = index + 1 < legs.length
      ? " The following leg will start at a different checkpoint. Its course, distance and answers will clear."
      : "";
    if (!window.confirm(`Remove leg ${index + 1} and its answers?${warning}`)) return;
    setLegs(removeLeg(legs, index));
    select(Math.min(index, legs.length - 2));
  }

  function change(i: number, leg: Leg) {
    setLegs(legs.map((item, j) => i === j ? leg : item));
  }

  return (
    <main className="h-dvh scroll-pt-4 overflow-y-auto bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-[66rem] flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/practice" prefetch={false} className="py-2 text-sm text-text-dim hover:text-text"
              onNavigate={(event) => {
                if (dirty && !window.confirm("Leave and discard this navigation log?")) event.preventDefault();
              }}>← All practice</Link>
            <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[0.18em] sm:block">SECTOR</span>
          </div>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.68rem] tracking-widest text-accent-bright uppercase">Simulation</span>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[66rem] px-3 py-5 sm:px-6 sm:py-9">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div>
            <h1 className="text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Navigation log</h1>
            <p className="mt-2 max-w-[37rem] text-sm leading-relaxed text-text-dim">
              Work each leg by hand, then compare your answers with the wind triangle.
              For study only. Your log stays in this tab and clears on reload.
            </p>
          </div>
          <div className="flex items-center gap-4">
            {dirty && <button className="min-h-11 text-sm text-text-dim hover:text-text" onClick={() => replace(false)}>Start over</button>}
            <button className={secondary} onClick={() => replace(true)}>Try FAA example</button>
          </div>
        </div>

        {legs.length > 1 && (
          <select aria-label="Current leg" className="mb-3 block min-h-11 w-full min-w-0 truncate rounded-lg border border-border-strong bg-surface px-3 text-base lg:hidden"
            value={index} onChange={(event) => setIndex(Number(event.target.value))}>
            {legs.map((_, i) => <option key={i} value={i}>Leg {i + 1} · {title(start, legs, i)}</option>)}
          </select>
        )}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-7">
          <LegEditor
            index={index} leg={legs[index]} from={index ? legs[index - 1].to : start}
            changeFrom={(value) => index ? change(index - 1, { ...legs[index - 1], to: value }) : setStart(value)}
            change={(leg) => change(index, leg)}
            remove={legs.length > 1 ? remove : undefined}
            add={add} next={index + 1 < legs.length ? () => select(index + 1) : undefined}
          />

          <aside className="min-w-0 lg:sticky lg:top-4">
            <nav aria-label="Route" className="rounded-xl border border-border-strong bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-medium text-[#edf3f8]">Your route</h2>
                <p className="tnum text-xs text-text-dim">{checks.length} of {legs.length} checked</p>
              </div>
              <ol id="route-legs" className="my-3 grid max-h-72 gap-1.5 overflow-y-auto">
                {legs.map((leg, i) => (
                  <li key={i} className="min-w-0">
                    <button onClick={() => select(i)} aria-current={index === i ? "step" : undefined}
                      className="flex w-full items-baseline gap-3 rounded-lg border border-transparent px-2 py-2 text-left text-sm hover:bg-surface-2 focus-visible:outline-offset-[-2px] aria-current:border-accent/50 aria-current:bg-accent-wash">
                      <span className="font-mono text-xs text-accent-bright">{String(i + 1).padStart(2, "0")}</span>
                      <span className="min-w-0 wrap-anywhere">
                        {title(start, legs, i)}
                        <span className="tnum mt-1 block text-xs leading-relaxed text-text-dim">
                          {leg.review?.kind === "checked"
                            ? `${decimal(leg.review.input.distanceNm)} NM · ${decimal(leg.review.triangle.values.minutes)} min · ${decimal(leg.review.triangle.values.fuelGal, 2)} US gal`
                            : leg.review?.kind === "blocked" ? "No forward track" : "Unchecked"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <button className={`${secondary} w-full`} onClick={add}>+ Add leg</button>
              <p className="mt-2 text-xs leading-relaxed text-text-dim">New legs carry over wind, airspeed and fuel flow. Adjust them for each leg.</p>
              <CruiseTotals legs={legs} />
            </nav>
            <Guidance />
          </aside>
        </div>
        {legs.length > 1 && checks.length === legs.length && (
          <RouteLog checks={checks} names={legs.map((_, i) => title(start, legs, i))} compare={(i) => select(i, true)} />
        )}
      </div>
    </main>
  );
}

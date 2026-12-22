import { useState } from "react";
import type { Comparison } from "./entry";
import { bearing, decimal, display } from "./format";

interface RouteLogProps {
  checks: Comparison[];
  names: string[];
  compare: (index: number) => void;
}

export function RouteLog({ checks, names, compare }: RouteLogProps) {
  const [calculated, setCalculated] = useState(true);
  return (
    <section aria-labelledby="route-log-title" tabIndex={-1} id="route-log"
      className="mt-5 rounded-xl border border-border-strong bg-surface p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[0.68rem] tracking-widest text-accent-bright uppercase">Practice · Cruise only</p>
          <h2 id="route-log-title" className="mt-1 text-xl font-medium tracking-tight text-[#edf3f8]">Full navigation log</h2>
        </div>
        <div role="group" aria-label="Log values" className="flex rounded-lg border border-border-strong bg-bg p-0.5">
          {[false, true].map((value) => (
            <button key={String(value)} aria-pressed={value === calculated} onClick={() => setCalculated(value)}
              className="min-h-10 rounded-md px-4 text-sm text-text-dim hover:text-text aria-pressed:bg-surface-2 aria-pressed:text-accent-bright">
              {value ? "Calculated" : "Yours"}
            </button>
          ))}
        </div>
      </div>
      <ol className="tnum">
        {checks.map(({ input, triangle, answers }, index) => {
          const values = calculated ? triangle.values : answers;
          return (
            <li key={index} className="grid items-center gap-x-4 gap-y-1 border-t border-border py-3 lg:grid-cols-[13rem_1fr]">
              <button className="min-h-11 text-left text-sm wrap-anywhere text-accent-bright hover:underline"
                aria-label={`Compare leg ${index + 1}, ${names[index]}`} onClick={() => compare(index)}>
                {index + 1} · {names[index]} ↑
                <span className="block text-xs text-text-dim">{decimal(input.distanceNm)} NM</span>
              </button>
              <dl className="grid grid-cols-3 gap-2 text-sm wrap-anywhere sm:grid-cols-6">
                {[
                  ["Course °T", bearing(input.course)],
                  ["Correction °", display("correction", values.correction)],
                  ["Heading °T", display("heading", values.heading)],
                  ["GS kt", display("groundspeedKt", values.groundspeedKt)],
                  ["Time min", display("minutes", values.minutes)],
                  ["Fuel US gal", display("fuelGal", values.fuelGal)],
                ].map(([label, text]) => (
                  <div key={label}><dt className="text-xs text-text-dim">{label}</dt><dd>{text}</dd></div>
                ))}
              </dl>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs leading-relaxed text-text-dim">Select a leg to compare it. GS means groundspeed. L and R show left and right corrections.</p>
    </section>
  );
}

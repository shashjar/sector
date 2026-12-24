"use client";

import { lazy, useRef, useState, type ReactNode } from "react";
import {
  observeCrossCountry, practiceCrossCountry, reviewCrossCountry, startCrossCountry,
  type CrossCommand, type CrossView, type Trial,
} from "@/lib/practice/flight/crossCountry";
import { field } from "../../avionics/styles";
import { Brake } from "../Finish";
import { ClimbAction } from "../Inbound";
import { FlightRoom, type FlightControls } from "../FlightRoom";
import { Speed } from "../room/Clock";
import { initial, type Pace } from "../room/pace";
import { Sight, type ReadSight } from "../trafficView/sight";
import { Chart } from "./Chart";
import { CopperPriority } from "./Copper";
import { Review } from "./Review";

const Workspace = lazy(() => import("./Workspace"));

export function Priority(controls: FlightControls<CrossView, CrossCommand>) {
  const { seat: view, running, send } = controls;
  if (view.stage === "inbound" && !view.seat.limitation && !view.seat.arrival.landed) {
    return <ClimbAction going={view.seat.arrival.goingAround} running={running} send={send} />;
  }
  if (view.stage === "home") return <Brake seat={view.seat} running={running} send={send} />;
  if (view.stage === "copper") return <CopperPriority seat={view.seat} running={running} send={send} />;
  return null;
}

export default function CrossCountry({ chooser }: { chooser: ReactNode }) {
  const [trial, select] = useState<Trial>("normal");
  const [pace, setPace] = useState<Pace>("live");
  const [brief, plan] = useState("");
  const sight = useRef<ReadSight>(null);
  const chart = useRef<HTMLElement>(null);
  const chartButton = useRef<HTMLButtonElement>(null);
  return <Sight value={sight}>
    <FlightRoom lesson={{
      title: "Beyond the dam",
      forgetBriefing: () => plan(""),
      briefing: pace === "steps"
        ? "Paused on Center 122.450. Resume enables controls. Use Advance to fly and listen. Each action takes 0.05 s."
        : "Paused on Center 122.450. Monitor ATIS on Radio and record estimates on Card. Typing pauses the flight.",
      timing: { ...initial, pace },
      chooser: <>
        {chooser}
        <div className="mt-3 space-y-2 text-sm leading-5">
          <div>
            <p className="font-mono text-xs text-[#a8f4fb]">N734KT · Trainer A · Dam · 1800Z</p>
            <p className="my-1 text-xl">3,000 ft MSL · 87 kt · 357°M</p>
            <p>Via Viaduct to Alder Bend · 72 L aboard · Still air</p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 text-text-dim">
            <label className="grid min-w-0 gap-1">Scenario
              <select className={field + " bg-surface text-text"} value={trial} onChange={e => select(e.target.value as Trial)}>
                <option value="normal">First flight</option>
                <option value="closure">New report</option>
              </select>
            </label>
            <Speed value={pace} onChange={setPace} />
          </div>
          <button ref={chartButton} className="min-h-11 text-[#acf2ff] md:hidden" onClick={() => {
            chart.current?.focus({ preventScroll: true });
            chart.current?.scrollIntoView({ block: "start" });
          }}>View chart and frequencies ↓</button>
          <details>
            <summary className="min-h-11 cursor-pointer py-2.5 text-[#acf2ff]">Brief your route and alternate</summary>
            <p className="mb-2">Report over Quarry for Alder Bend. If the plan changes, consider South Fork and Mill for Copper Lake. Check the ridge and shelf. Plan 18 L/h in level cruise. Allow for turns and descent.</p>
            <p className="mb-2 text-text-dim">How will you check your position? What would prompt a diversion or an early stop?</p>
            <label>Route brief · optional
              <textarea className={field + " mt-1 block py-2"} autoComplete="off" spellCheck={false} rows={3}
                maxLength={600} value={brief} onChange={e => plan(e.currentTarget.value)} />
            </label>
          </details>
        </div>
      </>,
      illustration: <section tabIndex={-1} ref={chart} aria-label="Cross-country chart">
        <Chart />
        <button className="min-h-11 text-sm text-[#acf2ff] md:hidden" onClick={() => {
          chartButton.current?.focus({ preventScroll: true });
          chartButton.current?.scrollIntoView({ block: "center" });
        }}>Back to setup ↑</button>
      </section>,
      start: id => startCrossCountry(id, trial, brief), observe: observeCrossCountry,
      compare: reviewCrossCountry, practicePoint: practiceCrossCountry, retryFromEntry: true,
      priority: Priority,
      measure(view): CrossCommand | null {
        if (view.stage !== "inbound") return null;
        const scan = sight.current?.();
        return scan?.targets === view.seat.targets ? { kind: "observe", scan } : null;
      },
      reportsConflict: view => !!view.seat.limitation || (view.stage === "inbound" && view.seat.arrival.landed)
        || (view.stage === "home" && !!view.seat.home.end) || (view.stage === "copper" && !!view.seat.copper.end),
      workspace: Workspace, slots: { review: Review },
    }} />
  </Sight>;
}

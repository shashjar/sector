"use client";

import { lazy, useRef, useState, type ReactNode } from "react";
import { practiceLesson, startLesson, type Command } from "@/lib/practice/flight/landingLesson";
import { defaultObjective } from "@/lib/practice/flight/landingLesson/focus";
import { observeLesson, reviewLesson, type Review as Result, type Seat } from "@/lib/practice/flight/landingLesson/view";
import { field } from "../../avionics/styles";
import { Brake } from "../Finish";
import { FlightRoom, type FlightReview } from "../FlightRoom";
import { ClimbAction } from "../Inbound";
import { Priority as RoutePriority } from "../crossCountry";
import { Chart } from "../crossCountry/Chart";
import { Speed } from "../room/Clock";
import { initial, type Pace } from "../room/pace";
import { Sight, type ReadSight } from "../trafficView/sight";
import { ObjectivePicker, Prediction } from "./Focus";
import { Review } from "./Review";
import { useStations, type Controls } from "./controls";

const Workspace = lazy(() => import("./Workspace"));

function Priority(controls: Controls) {
  const { route, circuit } = useStations(controls);
  const s = controls.seat.station;
  if (s.kind === "route") return <RoutePriority {...route} seat={s.view} />;
  if (s.kind !== "circuit") return null;
  const { view } = s;
  if (view.stage === "home") return <Brake {...circuit} seat={view.seat} />;
  if (view.seat.limitation || view.seat.arrival.landed) return null;
  return <ClimbAction {...circuit} going={view.seat.arrival.goingAround} />;
}

function reportsConflict({ station: s }: Seat) {
  if (s.kind === "taxi") return false;
  const { view: v } = s;
  return !!v.seat.limitation || v.stage === "inbound" && v.seat.arrival.landed
    || v.stage === "home" && !!v.seat.home.end || v.stage === "copper" && !!v.seat.copper.end;
}

function Stopped({ comparison, previous, restored }: FlightReview<Seat, Result>) {
  return comparison ? <Review result={comparison} previous={previous.at(-1)?.comparison ?? null} restored={restored} />
    : <p>Comparison unavailable for this attempt.</p>;
}

export default function LandingLesson({ chooser }: { chooser: ReactNode }) {
  const [pace, setPace] = useState<Pace>("live");
  const [objective, change] = useState(defaultObjective);
  const [interrupt, enable] = useState(true);
  const [brief, plan] = useState("");
  const sight = useRef<ReadSight>(null);
  const chart = useRef<HTMLElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  return <Sight value={sight}>
    <FlightRoom lesson={{
      title: "One more landing?",
      forgetBriefing: () => { change(defaultObjective); plan(""); },
      timing: { ...initial, pace },
      briefing: pace === "steps"
        ? "Paused on Lake Center 122.450. Resume, then Advance to fly."
        : "Paused on Lake Center 122.450. Use Radio for ATIS and Card to plan. Typing pauses the flight.",
      chooser: <>
        {chooser}
        <div className="mt-3 space-y-2 text-sm leading-5">
          <p className="font-mono text-xs leading-5 text-[#a8f4fb]">N734KT · Dam · 1800Z · 3,000 ft MSL · 87 kt · 357°M · 72 L</p>
          <p>Fly Trainer A to Alder Bend. At West ramp, secure the airplane, fly another circuit or return to Copper Lake.</p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 @min-[26rem]:grid-cols-[1fr_1fr_1.15fr]">
            <Speed value={pace} onChange={setPace} />
            <label className="grid min-w-0 gap-1">End checks
              <select className={field + " bg-surface"} value={interrupt ? "question" : "quiet"}
                onChange={e => enable(e.target.value === "question")}>
                <option value="question">Interruption</option>
                <option value="quiet">Quiet</option>
              </select>
            </label>
            <ObjectivePicker value={objective} onChange={change} />
          </div>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-medium text-[#acf2ff]">Plan the flight and predict the view · optional</summary>
            <div className="space-y-3 pb-2">
              <p>Start in cruise over Dam. The departure from Copper Lake is outside this exercise. Fly via Viaduct and Quarry in still air at 18 L/h in level cruise. Allow for turns, taxi, a go-around and the flight home.</p>
              <label className="grid gap-1">What would change your arrival or prompt an early stop?
                <textarea maxLength={600} autoComplete="off" value={brief} spellCheck={false} rows={2}
                  className={field + " py-2"} onChange={e => plan(e.currentTarget.value)} />
              </label>
              <Prediction value={objective} onChange={change} />
            </div>
          </details>
          <button className="min-h-11 text-[#acf2ff] md:hidden" ref={back} onClick={() => {
            chart.current?.focus({ preventScroll: true });
            chart.current?.scrollIntoView({ block: "start" });
          }}>Chart and frequencies ↓</button>
        </div>
      </>,
      illustration: <section ref={chart} tabIndex={-1} aria-label="Lesson chart">
        <Chart returnLeg />
        <button className="min-h-11 text-sm text-[#acf2ff] md:hidden" onClick={() => {
          back.current?.focus({ preventScroll: true });
          back.current?.scrollIntoView({ block: "center" });
        }}>Back to setup ↑</button>
      </section>,
      start: id => startLesson(id, { objective, interrupt, brief }), observe: observeLesson,
      compare: reviewLesson, practicePoint: practiceLesson, retryFromEntry: true,
      priority: Priority, reportsConflict, workspace: Workspace, slots: { review: Stopped },
      measure({ station: s, entered }): Command | null {
        if ((s.kind !== "route" && s.kind !== "circuit") || s.view.stage !== "inbound") return null;
        const scan = sight.current?.();
        return scan?.targets === s.view.seat.targets
          ? { entered, station: s.kind, command: { kind: "observe", scan } } : null;
      },
    }} />
  </Sight>;
}

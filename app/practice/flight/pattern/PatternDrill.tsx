"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { choices, decide, duration, open, report, view, type Choice, type Drill } from "@/lib/practice/flight/pattern/drill";
import { scenarios, type Scenario } from "@/lib/practice/flight/pattern/fixtures";
import { Review } from "./Review";
import { Outside, Scan, Track } from "./View";
import { bearing, caption, height, key, names, note, primary, stamp, status, type Reading } from "./common";

const selector = "min-h-[44px] min-w-0 rounded-md border border-border-strong bg-surface-2 px-2 text-base text-text";
const summary = "min-h-[44px] cursor-pointer content-center text-sm font-medium text-[#a8f4fb]";

function Inputs() {
  return (
    <details className="border-t border-border">
      <summary className={summary}>Inputs, instruments and limits</summary>
      <div className={note + " space-y-2 pb-3"}>
        <p>Each press advances the displayed time or stops at a new observation or model limit. Forward time centers the yoke.
          A bank stroke rolls at 20°/s for one second, holds, then applies the opposite roll for one second.
          It can miss the turn. Track plots your actual path.</p>
        <p>The entry uses level trim and 87% throttle. Descend selects a fixed lower trim and 61% throttle.
          Flare selects 10% throttle and 60% pull. Go around selects full power and 40% pull, retiring any landing instruction.
          Flaps stay at 20° in this narrow model. These presets are specific to the simulation.</p>
        <p>IAS is indicated airspeed in knots. Altitude is feet above mean sea level. Vertical speed in ft/min lags.
          Heading is magnetic. The practice aid uses true ground track and height above the field.</p>
        <p>Only exactly aligned, wings-level westbound contact is supported. A slow cue can appear during the flare.
          The model stops at first contact. Bounce, rollout and radio generation are outside this exercise.</p>
      </div>
    </details>
  );
}

function Brief({ d, select, start }: { d: Drill; select: (s: Scenario) => void; start: () => void }) {
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-4 px-3 py-4 sm:gap-8 sm:p-6 lg:grid-cols-2">
      <div className="space-y-3">
        <p className={caption}>Alder Bend · Trainer A</p>
        <h1 className="text-3xl font-medium tracking-tight">Pattern and landing</h1>
        <p>Choose when to turn, descend, flare or go around. Every input flies a fixed interval, then time stops.</p>
        <label className="block text-sm">Start
          <select aria-label="Start" value={d.scenario} className={selector + " mt-1 block w-full"}
            onChange={e => select(e.currentTarget.value as Scenario)}>
            {Object.entries(scenarios).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <p className={note}>Runway 27 · Left traffic south · 1,100 ft MSL. Fly east on downwind, north on base and west on final.
          Look outside, check the wind and traffic, and plan when you’ll discontinue. Tower observations are supplied.</p>
        <p className={note}>Identify the runway yourself. A landing instruction, a clear runway and a manageable approach are separate checks.
          You can stop to review at any decision.</p>
        <Inputs />
        <button className={primary} onClick={start}>Take the seat</button>
        <p className="text-xs text-text-dim">Fictional field · Calm daylight · Instructor review pending · No flight credit</p>
      </div>
      <div className="aspect-video overflow-hidden rounded-lg border border-border">
        <Track path={d.path} heading={d.plane.flight.air.headingTrueDeg} />
      </div>
    </div>
  );
}

function Observation({ v, scenario }: { v: Reading; scenario: Scenario }) {
  const { permission, traffic, going, end } = v;
  const text = end ? v.reason ?? (v.contact ? "First contact · Review the transfer" : going ? "Review your climb" : "Review your approach")
    : going ? "Going around · Fresh instructions needed"
    : permission === "withdrawn" ? "Landing authority withdrawn"
    : permission === "unavailable" ? "Update missed off final · No landing clearance"
    : permission === "land" ? "Runway 27 · Cleared to land"
    : scenario === "continue" ? "Continue · Landing unresolved"
    : "Left traffic 27 · No landing clearance";
  const caution = !!v.reason || traffic === "occupied" || permission === "withdrawn" || permission === "unavailable";
  return (
    <div role="status" className={"border-l-2 px-2 py-1 text-sm " + (caution ? "border-accent bg-accent-wash" : "border-[#70cfd3] bg-surface-2")}>
      <p className={caution ? "font-semibold text-accent-bright" : "font-medium text-text"}>{text}</p>
      <p className="text-xs text-text-dim">
        Supplied · {traffic === "unknown" ? "Traffic unknown" : traffic === "occupied" ? "Runway occupied" : "Runway clear"}
        {v.slow && " · Slow cue"}{v.highAlpha && " · High angle of attack"}
      </p>
    </div>
  );
}

function Actions({ d, act }: { d: Drill; act: (c: Choice) => void }) {
  const active = choices(d);
  const prefix = useId();
  function button(c: Choice) {
    const interval = duration(d, c);
    const hint = c === "ten" || c === "five" || c === "one" || c === "half" ? undefined : prefix + c;
    return (
      <button key={c} className={key + " flex flex-wrap items-center justify-center gap-x-1 px-1!"}
        aria-label={names[c]} aria-describedby={hint} onClick={() => act(c)}>
        <span>{names[c]}</span>
        {hint && <span className="text-xs text-text-dim" id={hint}>{interval} s</span>}
      </button>
    );
  }
  const turns = active.filter(c => c === "enter" || c === "left" || c === "descend");
  if (d.plane.going || active.includes("complete")) return (
    <div className="space-y-2">
      {d.plane.going
        ? <p className={note}>Check height, pitch and speed. The airplane can keep descending after a power change.</p>
        : <p className={note}>The update paused the turn. Finish the remaining input or go around.
          A power change alone leaves the bank in place.</p>}
      <div className="grid grid-cols-2 gap-1">{active.map(button)}</div>
    </div>
  );
  return (
    <div role="group" aria-label="Timed inputs" className="space-y-1.5">
      <div className="flex items-center gap-1">
        <span className="text-xs text-text-dim">Ahead</span>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 @min-[14rem]:grid-cols-4">
          {active.slice(0, 4).map(button)}
        </div>
      </div>
      {!!turns.length && <div className="grid grid-cols-1 gap-1 @min-[14rem]:grid-cols-3">{turns.map(button)}</div>}
      <div className="grid grid-cols-2 gap-1">{button("flare")}{button("go")}</div>
    </div>
  );
}

function Desk({ d, v, change, end }: { d: Drill; v: Reading; change: (next: Drill) => void; end: () => void }) {
  const { cross, height: z, trackTrue, distance, bearing: toThreshold } = v.picture;
  const heading = useRef<HTMLHeadingElement>(null);
  const group = v.end || (v.going ? "going" : choices(d).includes("complete") ? "paused" : "approach");
  useLayoutEffect(() => {
    const title = heading.current;
    if (!title) return;
    title.focus({ preventScroll: true });
    // Replacing the controls can leave their new heading above a short
    // viewport. Keep the seat still whenever the heading is already visible.
    const room = title.closest("main");
    const top = room?.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    const rect = title.getBoundingClientRect();
    if (room && (rect.top < top || rect.bottom > room.getBoundingClientRect().bottom)) {
      room.scrollBy({ top: rect.top - top - 4 });
    }
  }, [group]);
  return (
    <section className="@container min-w-0 space-y-2 p-2 sm:p-3 lg:space-y-4 lg:p-4">
      <div aria-live="polite">
        <h1 ref={heading} tabIndex={-1} className="font-medium tracking-tight text-white outline-none lg:text-xl">{status(d)}</h1>
        <p className="font-mono text-xs text-text-dim">
          Aid · {height(z)} high · {bearing(trackTrue)}T ·{" "}
          <span className="inline-block">{cross ? height(Math.abs(cross)) + (cross > 0 ? " N" : " S") : "On axis"}</span>
        </p>
      </div>
      <Observation v={v} scenario={d.scenario} />
      {v.end ? <button className={primary + " w-full"} onClick={end}>Review this attempt</button> : <>
        <Actions d={d} act={choice => change(decide(d, choice))} />
        {!v.going && <label className="flex flex-wrap items-center justify-between gap-1 text-sm">
          I identify Runway
          <select className={selector} value={v.identified ?? ""} onChange={e => change(report(d, e.currentTarget.value || null))}>
            <option value="">Unsure</option>
            {["09", "18", "27", "36"].map(id => <option key={id}>{id}</option>)}
          </select>
        </label>}
      </>}
      <details className="border-t border-border">
        <summary className={summary}>Position and bank</summary>
        <div className={note + " space-y-2 pb-3"}>
          <p>Runway 27 threshold · {height(distance)} horizontally{toThreshold === null ? "" : ", bearing " + bearing(toThreshold) + "T"}.
            Track and offset above use the extended centerline.</p>
          <p>Bank · {Math.abs(v.bank)}°{v.bank === 0 ? "" : v.bank < 0 ? " left" : " right"}.
            How will the picture change if you wait one more interval?</p>
        </div>
      </details>
      <Inputs />
    </section>
  );
}

export default function PatternDrill() {
  const [d, set] = useState(() => open("circuit"));
  const [earlier, keep] = useState<Drill>();
  const [stage, show] = useState<"brief" | "seat" | "review">("brief");
  const top = useRef<HTMLElement>(null);
  const v = view(d);
  useLayoutEffect(() => {
    top.current?.scrollTo({ top: 0 });
    if (stage !== "brief") top.current?.focus({ preventScroll: true });
  }, [stage]);
  function again() {
    keep(d);
    set(open(d.scenario));
    show("seat");
  }
  return (
    <main ref={top} tabIndex={-1} aria-label="Pattern rehearsal" className="h-dvh overflow-y-auto bg-bg text-text outline-none [overflow-wrap:anywhere]"
      onKeyDownCapture={event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); }}>
      <header className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center justify-between gap-x-2 border-b border-border bg-surface px-2 sm:px-5">
        <span className="text-sm font-medium text-accent-bright">Simulation</span>
        {stage !== "brief" && <span className="font-mono text-xs text-text-dim">{stamp(v.time)} · Paused</span>}
        {stage === "seat" && <button className={key} onClick={() => show("review")}>End &amp; review</button>}
        {stage === "review" && <button className={key} onClick={again}>Try again</button>}
      </header>
      {stage === "brief" ? <Brief d={d} select={s => set(open(s))} start={() => show("seat")} />
        : stage === "review" ? <Review d={d} earlier={earlier} change={() => {
          keep(undefined);
          set(open(d.scenario));
          show("brief");
        }} /> : (
          <div className="mx-auto grid max-w-[96rem] grid-cols-[minmax(0,1fr)] items-start lg:grid-cols-[minmax(0,1fr)_min(23rem,46%)] [@media(min-width:34rem)_and_(max-height:30rem)]:grid-cols-[minmax(0,1fr)_45%]">
            <section aria-label="Pilot seat" className="min-w-0 lg:sticky lg:top-12 [@media(min-width:34rem)_and_(max-height:30rem)]:sticky [@media(min-width:34rem)_and_(max-height:30rem)]:top-12">
              <Outside path={d.path} reading={v} />
              <Scan v={v} />
            </section>
            <Desk d={d} v={v} change={next => set(previous => previous === d ? next : previous)} end={() => show("review")} />
          </div>
        )}
    </main>
  );
}

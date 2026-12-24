"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { field, trainer } from "@/lib/practice/flight/fixtures/localLesson";
import { beginParking, decide, exitName, observeParking, type Command, type ParkingSeat } from "@/lib/practice/flight/parking";
import { stepMs } from "@/lib/practice/flight/session";
import { EndChecks } from "./EndChecks";
import { ParkingView } from "./ParkingView";

type Phase = ParkingSeat["phase"];
const actions: Record<Phase, readonly (readonly [Command, string])[]> = {
  rollout: [["slow", "Slow for Delta"], ["coast", "Coast toward Delta"]],
  delta: [["delta", "Turn left onto Delta"], ["continue", "Continue to Echo"]],
  missed: [["continue", "Slow for Echo"], ["delta", "Try Delta"]],
  echo: [["echo", "Turn left onto Echo"], ["continue", "Continue past Echo"]],
  boundary: [["report", "Report clear"], ["continue", "Continue to the exit stop"]],
  tower: [["report", "Report clear to Tower"]],
  handoff: [["ground", "Acknowledge and select COM 1"]],
  request: [["request", "Request taxi to West ramp"]],
  brief: [["viaA", "Read back via Alpha"], ["viaF", "Read back via Foxtrot"]],
  ready: [["taxi", "Taxi to the junction"]],
  turn: [["left", "Turn left"], ["right", "Turn right"]],
  gap: [["repeat", "Ask Ground to repeat"]],
  amend: [["briefPark", "Read back the original spot"], ["briefAlternate", "Read back the alternate stand"]],
  foxtrot: [["park", "Taxi to the original spot"], ["alternate", "Taxi to the alternate stand"]],
  shutdown: [],
};
const heading: Record<Phase, string> = {
  rollout: "Touchdown on 27", delta: "Delta ahead", missed: "Delta behind", echo: "Echo ahead",
  boundary: "Are you clear?", tower: "Stopped clear", handoff: "Change frequency", request: "Hold for Ground",
  brief: "Brief the route", ready: "Leaving the exit", turn: "Joining Foxtrot", gap: "Stopped on Foxtrot",
  amend: "Parking change", foxtrot: "Choose the stop", shutdown: "West ramp",
};
const base = "min-h-11 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-bright";
const primary = base + " bg-accent-bright text-bg hover:bg-[#ffce75]";
const key = base + " border border-border-strong bg-surface hover:bg-surface-2";
const quiet = "min-h-11 text-sm text-text-dim underline underline-offset-4 hover:text-text";
const label = "text-xs font-medium uppercase tracking-wider text-text-dim";

function clock(tick: number) {
  const seconds = Math.floor(tick * stepMs / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function context(state: ParkingSeat) {
  const { surface, phase, way } = state;
  if (phase === "rollout") return "You choose each move. A simulated crew steers and makes the calls.";
  if (phase === "boundary" && way) {
    const line = field.holds[way === "D" ? "d27" : "e27"].line[1];
    const gap = surface.northM - line;
    return "Nose " + (trainer.noseM - gap).toFixed(1) + " m beyond the line. Tail " + (trainer.tailM + gap).toFixed(1) + " m before it.";
  }
  if (phase === "tower") return "The whole airplane is beyond the line. Hold for the handoff.";
  if (phase === "gap") return "Stay stopped until you can confirm the instruction.";
  if (phase === "missed") return "The 20 m turn is behind you. Echo is still ahead.";
  if (phase === "foxtrot") return "The crew will follow the loop and brake at your selected spot.";
  return null;
}

function Review({ state, retry }: { state: ParkingSeat; retry: (different: boolean) => void }) {
  const { exit, stand, surface, checks, history, distanceM, cleared27, end } = state;
  return <section className="space-y-2 sm:space-y-4" aria-label="Review">
    {end !== "secured" && end !== "incomplete" && <p className="text-sm leading-5 sm:text-base sm:leading-6">{state.message}</p>}
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:gap-y-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm sm:p-4">
      {[
        ["Runway 27", cleared27 ? "Clear at " + clock(cleared27) : "Still occupied"],
        ...(state.entered18 !== null ? [["Runway 18", state.cleared18 ? "Clear at " + clock(state.cleared18) : "Still occupied"]] : []),
        ["Exit stop", exit ? exitName[exit] : "Unconfirmed"],
        ["Travel", Math.round(distanceM).toLocaleString("en-US") + " m"],
        ["Stand", stand === "park" ? "Original" : stand === "alternate" ? "Alternate" : "Unconfirmed"],
      ].map(([title, value]) =>
        <div key={title}><dt className="text-xs text-text-dim">{title}</dt><dd className="mt-0.5 font-medium">{value}</dd></div>)}
    </dl>
    {checks && <dl className="grid grid-cols-3 gap-x-2 text-sm">
      {checks.rows.map(row => <div className="min-w-0 break-words" key={row.title}>
        <dt className="text-xs text-text-dim">{row.title}</dt>
        <dd className={row.state === "Verified" ? "text-[#9fe3c6]" : ""}>{row.state}</dd>
      </div>)}
    </dl>}
    {end !== "secured" && <p className="text-sm text-text-dim">
      {surface.speedMps > 0 && "Paused while moving. "}{checks?.interrupted && "Checks still set aside. "}Shutdown unresolved.
    </p>}
    <div className="grid grid-cols-2 gap-2">
      <button className={primary} onClick={() => retry(false)}>Try again</button>
      <button className={key} onClick={() => retry(true)}>Next case</button>
    </div>
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer pt-3">Event trace</summary>
      <ol className="space-y-3">
        {history.map(({ tick, message, surface }, index) => <li key={index}>
          <p>{message}</p>
          <p className="mt-1 font-mono text-xs text-text-dim">
            Tick {tick} · E {surface.eastM.toFixed(1)} · N {surface.northM.toFixed(1)} m · {surface.speedMps.toFixed(1)} m/s
          </p>
        </li>)}
      </ol>
    </details>
  </section>;
}

function Decision({ state, send }: { state: ParkingSeat; send: (command: Command) => void }) {
  const { phase, surface, message, clearance } = state;
  const options = actions[phase];
  const explain = context(state);
  return <section className="space-y-3" aria-label="Next action">
    <div aria-live="polite" className="space-y-2">
      {clearance && clearance !== message &&
        <p className="text-sm leading-5 text-text-dim">{clearance}</p>}
      <p className="text-[0.9375rem] leading-6">{message}</p>
      {explain && <p className="text-sm leading-5 text-text-dim">{explain}</p>}
    </div>
    <div className="grid gap-2">
      {state.tune && <button className={key} onClick={() => send("tune")}>
        Assisted tuning · {state.tune} · restore audio if muted
      </button>}
      {options.map(([command, title]) =>
        <button key={title} className={options.length === 1 ? primary : key} onClick={() => send(command)}>{title}</button>)}
      {surface.speedMps > 0 && <button className={key} onClick={() => send("brake")}>Brake to a stop</button>}
    </div>
  </section>;
}

export function ParkingDrill() {
  const [world, set] = useState(() => beginParking());
  const state = observeParking(world);
  const { phase, end, surface, checks, radio } = state;
  const send = (command: Command) => set(current => current === world ? decide(current, command) : current);
  const retry = (different: boolean) => set(beginParking(different ? world.trial === "A" ? "B" : "A" : world.trial));
  const main = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [phase, end]);
  const name = end ? end === "secured" ? "Trainer A secured" : "Attempt review" : heading[phase];
  return <main ref={main} style={{ overflowWrap: "anywhere" }} className="h-dvh overflow-y-auto bg-bg px-3 pb-10 text-text sm:px-6">
    <div className="mx-auto max-w-6xl">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 sm:mb-6 sm:py-5">
        <div>
          <p className={label}>Simulation · Alder Bend</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-3xl" style={{ outline: "none" }} tabIndex={-1} ref={title}>{name}</h1>
        </div>
        {end || checks?.ready ? <span className="text-sm text-text-dim">Case {world.trial}</span>
          : <button className={quiet} onClick={() => send("end")}>End attempt</button>}
      </header>
      <div className="grid items-start gap-3 lg:grid-cols-[1.35fr_1fr] lg:gap-8">
        <div className="min-w-0 lg:sticky lg:top-5">
          <ParkingView state={state} />
          <dl className="mt-2 flex flex-wrap justify-between gap-x-2 gap-y-1 text-sm tabular-nums sm:mt-4 sm:text-base">
            <div><dt className="text-xs text-text-dim">Speed</dt><dd>{surface.speedMps.toFixed(1)} m/s</dd></div>
            <div><dt className="text-xs text-text-dim">Heading</dt><dd>{Math.round(surface.headingTrueDeg)}°T</dd></div>
            <div><dt className="text-xs text-text-dim">{radio ? "COM " + radio.com : "COM"}</dt><dd>{radio ? (radio.channelKHz / 1000).toFixed(3) : "Radio dark"}</dd></div>
            <div><dt className="text-xs text-text-dim">Elapsed</dt><dd>{clock(state.tick)}</dd></div>
          </dl>
        </div>
        <div className="min-w-0 space-y-4">
          {end ? <Review state={state} retry={retry} /> : checks ? <>
            <EndChecks checks={checks} brake={surface.parkingBrake} send={send} settle={() => send({ kind: "settle" })} />
            {checks.ready && <button className={primary + " w-full"} onClick={() => send("end")}>Finish and review</button>}
          </> : <Decision state={state} send={send} />}
          <details className="border-t border-border pt-1 text-sm leading-6 text-text-dim">
            <summary className="min-h-11 cursor-pointer pt-2">About this exercise</summary>
            Each choice runs a supplied crew trace. Time pauses between decisions, even while rolling. The diagram faces north.
            The outline includes both wings and the tail. The shaded band marks protected pavement and its surroundings.
            Radio turns are scripted and take no time. Use an applicable aircraft checklist with your instructor.
          </details>
        </div>
      </div>
    </div>
  </main>;
}

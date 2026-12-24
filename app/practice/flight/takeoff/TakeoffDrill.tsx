"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { forward, scan } from "@/lib/practice/flight/projection";
import { beginFlight, decide, flights, observeFlight, type Choice, type Flight } from "@/lib/practice/flight/takeoff/drill";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { mountSeat, type SeatReading } from "../outside/renderer";
import { FlightReview } from "./FlightReview";

type View = ReturnType<typeof observeFlight>;
const base = "min-h-11 min-w-11 rounded-md px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-bright";
const key = base + " border border-border-strong bg-surface-2 hover:bg-border";
const quiet = base + " text-text-dim hover:bg-surface-2 hover:text-text";
const label = "text-[0.6875rem] leading-4 font-medium tracking-wider text-text-dim uppercase";
const ahead = { ...forward, downDeg: 6 };
const headings = {
  aligned: "Lined up", rolling: "Takeoff roll", braking: "Braking", disputed: "Roll paused", climb: "Airborne",
  held: "Stayed stopped", complete: "Flight paused", stopped: "Stopped on 27", recontact: "Recontact",
  edge: "Runway edge", overrun: "Runway overrun", unsupported: "Model limit",
};
const command: Record<Choice, string> = {
  hold: "Stay stopped", roll: "Roll", reject: "Reject", brake: "Finish braking", rotate: "Rotate",
  pull: "Full pull", ease: "65% pull", center: "Center",
};
const percent = (v: number) => Math.round(100 * v) + "%";
const ias = (v: number | null, valid: boolean) => v === null ? valid ? "Off scale" : "—" : Math.round(v);
const clock = (sec: number) => [Math.floor(sec / 60), Math.floor(sec % 60)].map(v => String(v).padStart(2, "0")).join(":");

function Windshield({ seat, panel }: { seat: SeatSnapshot; panel: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof mountSeat<DeckFrame>> | null>(null);
  const [reading, read] = useState<SeatReading | null>(null);
  useEffect(() => {
    const scene = mountSeat<DeckFrame>(canvas.current!, read, installCabin);
    renderer.current = scene;
    return () => { scene.dispose(); renderer.current = null; };
  }, []);
  useEffect(() => { renderer.current?.show({ ...seat, look: panel ? scan : ahead }); }, [seat, panel]);
  return (
    <div className="relative overflow-hidden bg-bg">
      <canvas ref={canvas} className="block aspect-video w-full sm:aspect-[16/10]"
        role="img" aria-label={reading?.text ?? "Trainer A pilot seat"} />
      {reading?.visible === false && (
        <p className="absolute inset-0 overflow-auto bg-surface p-4 text-sm">{reading.text} Use the readings and step controls.</p>
      )}
    </div>
  );
}

function Instruments({ view }: { view: View }) {
  const r = view.readings;
  const values = [
    ["IAS · kt", ias(r.airspeedKt, view.pitotAvailable)],
    ["RPM", Math.round(r.rpm)], ["Pitch · °", r.pitchDeg?.toFixed(1) ?? "—"],
    ["VSI · fpm", Math.round(r.verticalFpm)],
    ["MSL · ft", r.altitudeFtMsl === null ? "—" : Math.round(r.altitudeFtMsl)],
    ["HDG · °M", r.headingMagDeg === null ? "—" : Math.round(r.headingMagDeg) % 360],
  ];
  return (
    <dl aria-label="Indications" className="grid grid-cols-4 divide-x divide-border border-t border-border bg-surface text-center sm:grid-cols-6">
      {values.map(([name, value], i) => (
        <div key={name} className={i > 3 ? "sr-only sm:not-sr-only sm:py-3" : "py-1.5 sm:py-3"}>
          <dt className={label}>{name}</dt>
          <dd className="tnum text-base leading-6 font-medium text-white sm:text-xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function PriorReadings({ prior }: Pick<View, "prior">) {
  if (!prior.length) return null;
  return (
    <table className="tnum mt-3 w-full border-t border-border text-right text-sm text-text-dim sm:mt-5">
      <caption className="sr-only">Indications before the last three decisions</caption>
      <thead className={label}>
        <tr><th className="py-2 text-left font-medium">Earlier</th><th>IAS · kt</th><th>RPM</th><th>VSI · fpm</th></tr>
      </thead>
      <tbody>
        {prior.map(p => (
          <tr key={p.seconds}>
            <th scope="row" className="py-0.5 text-left font-normal">{clock(p.seconds)}</th>
            <td>{ias(p.airspeedKt, p.pitotAvailable)}</td><td>{Math.round(p.rpm)}</td><td>{Math.round(p.verticalFpm)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function note(v: View) {
  switch (v.phase) {
    case "aligned": return "Check the call. Decide whether to roll. Time pauses after each choice.";
    case "rolling": return v.pull ? "Roll centers the yoke. Keep pull holds full travel." : "Roll centers the yoke. Rotate requests full pull.";
    case "climb": return "Mains released. Set the yoke for the next step.";
    case "braking": return "Idle and full brakes latched. Still moving.";
    case "disputed": return "Movement without takeoff authority. The airplane is still rolling.";
    case "overrun": return "The nose passed the runway end on the ground. Motion suspended.";
    case "edge": return "The aircraft outline touched a pavement edge. Motion suspended.";
    case "held": return "No roll. The airplane is still on the runway.";
    case "complete": return "Twenty seconds since liftoff. Compare height and vertical speed.";
    case "stopped": return "At rest on the runway. Brakes held.";
    case "recontact": return "The mains met the surface again. Showing the last supported sample.";
    case "unsupported": return "Outside this model (" + v.reason + "). Showing the last supported sample.";
  }
}

function buttonText(c: Choice, v: View) {
  if (c === "roll" && v.phase === "aligned") return "Begin roll";
  if (c === "rotate" && v.pull) return "Keep pull";
  return command[c];
}

// The stop control stays in its own slot during the late Tower caption.
// Keyboard auto-repeat cannot accept another decision.
export default function TakeoffDrill() {
  const [d, set] = useState(() => beginFlight("A"));
  const [review, showReview] = useState(false);
  const [panel, scanPanel] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const v = useMemo(() => observeFlight(d), [d]);
  const ended = !v.choices.length;
  const wind = v.wind?.kind === "directional" ? Math.round(v.wind.speedKt) + " kt headwind" : "Calm";
  const fixed = v.phase !== "aligned" && !ended;
  const focusAction = useRef(false);
  function reset(flight: Flight) {
    focusAction.current = flight === d.flight;
    set(beginFlight(flight));
    scanPanel(false);
    showReview(false);
    top.current?.scrollTo(0, 0);
  }
  function choose(c: Choice) {
    focusAction.current = true;
    set(current => current === d ? decide(current, c) : current);
  }
  useEffect(() => {
    if (review) heading.current?.focus();
    if (focusAction.current && !actions.current?.contains(document.activeElement)) {
      actions.current?.querySelector("button")?.focus({ preventScroll: true });
    }
    focusAction.current = false;
  }, [review, d]);
  return (
    <main ref={top} className="h-dvh overflow-auto bg-bg text-text [overflow-wrap:anywhere]"
      onKeyDownCapture={e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); }}>
      <div className="mx-auto max-w-[88rem] sm:px-4 lg:px-7">
        <header className="flex min-h-12 items-center justify-between gap-1 px-2 sm:min-h-16 sm:px-0">
          <h1 className="text-sm"><strong className="text-accent-bright">Simulation</strong>
            <span className="hidden sm:inline"> · Alder Bend</span> · RWY 27</h1>
          <div className="flex items-center gap-1 sm:gap-3">
            <span className="hidden text-sm text-text-dim md:block">Trainer A · N734KT</span>
            {fixed ? <span className="px-2 text-sm">Flight {v.flight}</span> : (
              <select aria-label="Flight" value={v.flight} onChange={e => reset(e.target.value as Flight)}
                className={base + " bg-bg text-text"}>
                {flights.map(f => <option key={f} value={f}>Flight {f}</option>)}
              </select>
            )}
            {!review && <button className={quiet} aria-pressed={panel} onClick={() => scanPanel(!panel)}>
              {panel ? "Forward" : "Panel"}
            </button>}
          </div>
        </header>
        {review ? (
          <section className="mx-auto max-w-3xl px-3 py-2 sm:px-0">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-xl font-medium outline-none" tabIndex={-1} ref={heading}>Flight review</h2>
              <button className={key} onClick={() => reset(d.flight)}>Retry flight</button>
            </div>
            <FlightReview drill={d} />
          </section>
        ) : (
          <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-7">
            <section aria-label="Pilot seat" className="min-w-0 overflow-hidden sm:rounded-lg sm:border sm:border-border">
              {v.seat && <Windshield seat={v.seat} panel={panel} />}
              <Instruments view={v} />
            </section>
            <section className="min-w-0 px-3 pb-4 sm:px-0">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-medium text-white sm:text-2xl">{headings[v.phase]}</h2>
                <span className="font-mono text-sm text-text-dim">{clock(v.seconds)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-1 text-sm sm:mt-2">
                <span>{wind}</span>
                {v.remainingM !== null
                  ? <span className="tnum">{Math.round(Math.abs(v.remainingM))} m {v.remainingM < 0 ? "past end" : "ahead"}</span>
                  : v.readings.altitudeFtMsl !== null && <span className="tnum">{Math.round(v.readings.altitudeFtMsl)} ft MSL</span>}
              </div>
              <div className="my-2 border-y border-border py-2 sm:my-4 sm:py-4">
                <p className={label}><span className="md:hidden">N734KT · </span>Tower · 119.850 · Last call</p>
                <p className="mt-1 min-h-10 text-sm leading-5 sm:text-base">{v.tower}</p>
              </div>
              <dl className="grid grid-cols-4 gap-1">
                {[["Request", v.request], ["Lever", v.lever], ["Brakes", v.brake], ["Pull", v.pull]].map(([name, value]) => (
                  <div key={name}>
                    <dt className={label}>{name}</dt>
                    <dd className="tnum text-sm font-medium sm:text-base">{percent(Number(value))}</dd>
                  </div>
                ))}
              </dl>
              <div ref={actions} className="mt-3 grid grid-flow-col auto-cols-fr gap-2 sm:mt-5">
                {ended ? (
                  <>
                    <button className={base + " bg-accent text-bg hover:bg-accent-bright"}
                      onClick={() => { top.current?.scrollTo(0, 0); showReview(true); }}>Review flight</button>
                    <button className={key} onClick={() => reset(d.flight)}>Retry</button>
                  </>
                ) : v.choices.map((c, i) => (
                  <button key={i} className={c === "reject" || c === "brake"
                    ? base + " border border-accent/70 bg-accent-wash text-accent-bright hover:border-accent" : key}
                    onClick={() => choose(c)}>{buttonText(c, v)}</button>
                ))}
              </div>
              <p role="status" className="mt-2 text-sm text-text-dim">
                <span className="sr-only">{headings[v.phase]}, {clock(v.seconds)}. {Math.round(v.readings.rpm)} rpm. </span>
                {!ended && v.phase !== "braking" && v.phase !== "disputed" && <strong className="font-medium text-text">{v.phase === "rolling" ? "Roll step" : "Up to"} {v.interval} s. </strong>}
                {note(v)}
              </p>
              <PriorReadings prior={v.prior} />
              <details className="mt-2 border-t border-border text-sm text-text-dim sm:mt-5">
                <summary className="cursor-pointer py-3 font-medium text-text">About this drill</summary>
                <p>Fictional Alder Bend, Runway 27. Trainer A, N734KT. Flaps up, parking brake released. No live radio.</p>
                <p className="mt-2">Steering stays centered. Compare the throttle request with the lever, RPM and airspeed. Reject commands idle and full braking.</p>
                <p className="mt-2">Distance is a model aid from the nose. Off scale means outside the airspeed dial. No real speeds, procedures or performance margins.</p>
              </details>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { observed, runupCard, type Runup } from "@/lib/practice/flight/runup";
import { runupSeat } from "@/lib/practice/flight/runup/bench";
import { stepMs } from "@/lib/practice/flight/session";
import { help, label, primary, screen } from "../../avionics/styles";
import { Comparison, measure, Pause } from "./Decision";
import { button, RunupCard } from "./RunupCard";
import { useBench, type BenchHost } from "./useBench";

function Measurements({ drill }: { drill: Runup }) {
  const p = observed(drill.current);
  return (
    <dl aria-label="Simulation measurements" className="tnum flex max-h-[40dvh] min-w-0 shrink-0 flex-wrap justify-around gap-x-1 overflow-auto border-y border-border bg-[#060b10] px-1 py-1 text-center font-mono text-sm">
      {[
        ["Speed", measure(p.speedMps), "m/s"], ["Travel", measure(drill.distanceM), "m"],
        ["Engine", p.rpm ?? "—", "rpm"], ["Oil", p.oilPsi ?? "—", "psi"],
      ].map(([name, value, unit]) =>
        <div key={name}>
          <dt className={label}>{name}</dt>
          <dd aria-label={String(name)} className="text-[#b1edf2]">{value} <span className="text-xs text-text-dim">{unit}</span></dd>
        </div>)}
    </dl>
  );
}

function Controls({ host, toChecks, pending }: { host: BenchHost; toChecks: () => void; pending: Ref<HTMLButtonElement> }) {
  const { command, drill, view } = host;
  const { current } = drill;
  const p = observed(current), steps = view === "steps";
  return (
    <section aria-label="Run-up controls" className="@container grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Bravo pad</h2>
        <button type="button" className={button + " lg:hidden"} onClick={toChecks}>Checks ↓</button>
        <p className={label}>{steps ? "Steps" : "Running"} · {(current.tick * stepMs / 1000).toFixed(2)} s</p>
      </div>
      {drill.call === "pending" ? (
        <div className="grid items-center gap-1 rounded-lg border border-accent/60 bg-accent-wash p-2 @min-[16rem]:flex @min-[16rem]:gap-2">
          <p role="status" className="flex-1 text-xs leading-tight text-accent-bright @min-[16rem]:text-sm">Ground call pending</p>
          <button type="button" ref={pending} className={button + " scroll-mb-[4px] px-3!"} onClick={() => command({ kind: "defer" })}>Defer call</button>
        </div>
      ) : <p role="status" className={help}>
        {drill.call === "deferred" ? "Call deferred · No reply sent" : "Compare the checks and decide whether to continue."}
      </p>}
      <div className="grid gap-2 @min-[35rem]:grid-cols-[1.2fr_1fr]">
        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Throttle">
          {([0, 0.5, 1] as const).map(value =>
            <button key={value} className={button} type="button" aria-pressed={p.throttle === value}
              onClick={() => command({ kind: "throttle", value })}>{value === 0 ? "Idle" : 100 * value + "%"}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className={button} aria-label="Parking handle" aria-pressed={p.parkingBrake}
            disabled={!p.parkingBrake && p.speedMps !== 0} onClick={() => command({ kind: "parkingBrake", value: !p.parkingBrake })}>
            Brake · {p.parkingBrake ? "Set" : "Released"}
          </button>
          <button type="button" className={button} aria-label="Avionics switch" aria-pressed={p.avionics}
            onClick={() => command({ kind: "avionics", value: !p.avionics })}>
            Avionics · {p.avionics ? "On" : "Off"}
          </button>
        </div>
      </div>
      <p className={help}>Throttle {100 * p.throttle}% · {p.volts ?? "—"} V · Flaps {p.flaps ?? "—"}° · Trim centered</p>
      {steps ? <div className="grid grid-cols-2 gap-1 @min-[17rem]:grid-cols-4">
        <button type="button" className={button} onClick={host.run}>Run</button>
        {[10, 40, 100].map(count =>
          <button key={count} type="button" className={button} onClick={() => host.advance(count)}>
            +{count * stepMs / 1000} s
          </button>)}
      </div> : <p className={help}>Time runs while a check is open. Pause to return to steps.</p>}
    </section>
  );
}

type Props = { cockpit?: (seat: SeatSnapshot) => ReactNode };

/** Private host for the isolated run-up exercise. Full lessons consume just
 * RunupCard and the observation functions with their existing seat and clock. */
export function RunupBench({ cockpit }: Props) {
  const host = useBench();
  const { view, drill } = host;
  const { current } = drill;
  const [outside, show] = useState(true);
  const seat = useMemo(() => runupSeat(drill), [drill]);
  const active = view === "steps" || view === "running";
  const anchor = useRef<HTMLDivElement>(null), pad = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null);
  const pending = useRef<HTMLButtonElement>(null);
  const previous = useRef(view), scroll = useRef(0);
  function go(target: HTMLDivElement | null) {
    target?.scrollIntoView({ block: "start" });
    // On short or enlarged views the heading may fill the remaining height.
    // Keep a waiting call and its deliberate action within reach.
    if (target === pad.current && pending.current) {
      pending.current.scrollIntoView({ block: "nearest" });
      pending.current.focus({ preventScroll: true });
    } else target?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const returning = previous.current === "pause" && active;
    if (active !== (previous.current === "running" || previous.current === "steps")) {
      anchor.current?.scrollTo({ top: returning ? scroll.current : 0 });
      if (!active) anchor.current?.querySelector("button")?.focus({ preventScroll: true });
      else if (returning && scroll.current) sheet.current?.focus({ preventScroll: true });
      else pad.current?.focus({ preventScroll: true });
    }
    previous.current = view;
  }, [active, view]);
  return (
    <main className="flex h-dvh flex-col [overflow-wrap:anywhere]"
      onKeyDown={e => { if (e.key === "Enter" && e.repeat) e.preventDefault(); }}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-1 bg-surface px-2 py-1">
        <h1 className="text-sm"><strong className="text-accent-bright">Simulation</strong>
          <span className="hidden sm:inline"> · Trainer A · Alder Bend</span>
        </h1>
        <p className="hidden text-sm text-text-dim lg:block">
          {current.instruments.stack.com.powered ? "Ground 121.700 MHz · MIC 1" : "Stack dark"}
        </p>
        {active && <div className="flex gap-1">
          <button type="button" className={button} onClick={host.suspend}>Pause</button>
          <button type="button" className={button} onClick={() => host.decide("discontinue")}>Discontinue</button>
        </div>}
      </header>
      <Measurements drill={drill} />
      <div ref={anchor} className="min-w-0 overflow-auto p-2 lg:p-4" onScroll={event => {
        if (active) scroll.current = event.currentTarget.scrollTop;
      }}>
        {active ? <div className="mx-auto grid max-w-[96rem] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_25rem]">
          <div ref={pad} tabIndex={-1} className="grid min-w-0 gap-3 scroll-mt-2 lg:sticky lg:top-0">
            <Controls host={host} pending={pending} toChecks={() => go(sheet.current)} />
            {cockpit && seat && outside && <div className="overflow-hidden rounded-lg border border-border [&_canvas]:h-[clamp(200px,38dvh,430px)]!">
              {cockpit(seat)}
            </div>}
            <div className="flex flex-wrap justify-between gap-2">
              {cockpit && <button type="button" className={button} onClick={() => show(!outside)}>
                {outside ? "Stow view" : "Show cockpit"}
              </button>}
              {current.tick === 0 && <button type="button" className={button} onClick={() => host.retry("interrupted")}>
                Start interrupted · Full demand selected
              </button>}
            </div>
          </div>
          <div ref={sheet} tabIndex={-1} className="grid min-w-0 gap-2">
            <div className="sticky top-0 z-10 grid grid-cols-2 gap-1 bg-bg py-1 lg:hidden [@media(max-height:480px)]:static">
              <button type="button" className={button} onClick={() => go(pad.current)}>Controls ↑</button>
              <button type="button" className={button} onClick={() => host.command({ kind: "throttle", value: 0 })}>Set idle</button>
              {drill.call === "pending" && <p className={help + " col-span-2 text-accent-bright!"}>Call pending</p>}
            </div>
            <RunupCard drill={runupCard(drill)} command={host.command} />
            <button type="button" className={primary} onClick={() => host.decide("continue")}>Continue study</button>
            <p className={help}>Compare your decision. No taxi or takeoff authority.</p>
          </div>
        </div> : <div className={screen + " mx-auto grid max-w-lg gap-3"}>
          {view === "pause" ? <Pause host={host} /> : <Comparison host={host} decision={view} />}
        </div>}
      </div>
    </main>
  );
}

import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { key } from "@/app/practice/avionics/styles";
import { InstrumentReview } from "@/app/practice/flight/instruments/InstrumentReview";
import { Instruments } from "@/app/practice/flight/instruments/Instruments";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import { startCom } from "@/lib/practice/flight/com";
import { observeAir, stepAir, type AirControls } from "@/lib/practice/flight/dynamics";
import { calm, cruise, neutral } from "@/lib/practice/flight/dynamics/bench";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import {
  changeInstruments, instrumentSeat, panelReading, startIndications, stepIndications,
  type InstrumentCommand, type NavSignal,
} from "@/lib/practice/flight/indications";
import { runningSystems, stepSystems, type SystemsControls } from "@/lib/practice/flight/systems";

// A paused bench in a steady right turn, abeam the midpoint of the local leg.
// A supplied signal is separate from tuning. No receiver contacts a service.
const { dam, quarry } = field.landmarks;
const navSignal: NavSignal = { course: "dam-quarry", channelKHz: 111500, usable: true };
const controls: AirControls = { ...neutral, drive: 0.539742, trim: 0.075635 };
function initial() {
  const systems = stepSystems(runningSystems({ fuelL: 72 }), { throttle: controls.drive }).state;
  const observation = observeAir({
    ...cruise, pitchDeg: 3.513422, bankDeg: 20,
    positionM: [(dam[0] + quarry[0]) / 2, (dam[1] + quarry[1]) / 2 + 926, 883.92],
  }, controls, calm);
  if (observation.kind !== "airborne") throw new Error(observation.reason);
  const air = observation.sample;
  const model = startIndications({
    tick: 0, systems, weather: calm, motion: { kind: "air", ...air }, navSignal,
  }, startCom("cruise"));
  return { systems, air, model };
}

function advance(state: ReturnType<typeof initial>, steps: number, switches: Partial<SystemsControls>) {
  let { systems, air, model } = state;
  for (let i = 0; i < steps; i++) {
    const next = stepSystems(systems, switches);
    const result = stepAir(air, { ...controls, drive: next.drive, flapsDeg: systems.flapsDeg }, calm);
    if (result.kind !== "airborne") throw new Error("Outside the turn fixture");
    systems = next.state;
    air = result.sample;
    model = stepIndications(model, {
      tick: model.tick + 1, systems, weather: calm, motion: { kind: "air", ...air }, navSignal,
    }, ["heading"]);
  }
  return { systems, air, model };
}

function Fixture() {
  const [state, update] = useState(initial);
  const [review, setReview] = useState(false);
  const cockpit = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
  const seat = useMemo(() => instrumentSeat(state.model), [state.model]);
  const snapshot = useMemo(() => {
    const indications = panelReading(seat);
    if (!indications) throw new Error("Unsupported pressure");
    return {
      tick: state.model.tick, weather: calm, pose: state.air, indications,
      controls: { ...controls, ...state.systems.controls, parkingBrake: false, brake: 0, ptt: false },
    };
  }, [state, seat]);
  function step(ticks: number, changes: Partial<SystemsControls> = {}) {
    update(s => advance(s, ticks, changes));
  }
  function command(c: InstrumentCommand) {
    update(s => ({ ...s, model: changeInstruments(s.model, c) }));
  }
  const { battery, avionics } = state.systems.controls;
  return (
    <main className="flex h-dvh flex-col [overflow-wrap:anywhere]">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 text-sm">
        <h1><strong className="text-accent-bright">Simulation</strong><span className="hidden sm:inline"> · Alder Bend</span></h1>
        <span className="hidden text-text-dim lg:block">Trainer A · Instrument cross-check</span>
        <button className={key + " lg:hidden"} onClick={() => cockpit.current?.focus()}>Cockpit</button>
        <button className={key} onClick={() => {
          setReview(!review);
          panel.current?.scrollIntoView({ block: "start" });
        }}>{review ? "Resume" : "Review"}</button>
      </header>
      <div className="mx-auto grid w-full max-w-[96rem] items-start gap-3 overflow-auto p-2 lg:grid-cols-[minmax(0,1fr)_26rem] lg:p-4">
        <div tabIndex={-1} ref={panel} className="min-w-0 scroll-mt-2 lg:col-start-2">
          <div hidden={review}><Instruments seat={seat} dispatch={command} /></div>
          {review && <InstrumentReview gauges={state.model.gauges} tick={state.model.tick} />}
        </div>
        <div tabIndex={-1} ref={cockpit} className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
          <div className="overflow-hidden rounded-lg border border-border [&_canvas]:h-[clamp(240px,56dvh,560px)]!">
            <Cockpit seat={snapshot} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={key} disabled={review} aria-label="Battery switch" aria-pressed={battery}
              onClick={() => step(1, { battery: !battery })}>Battery · {battery ? "On" : "Off"}</button>
            <button className={key} disabled={review} aria-label="Avionics switch" aria-pressed={avionics}
              onClick={() => step(1, { avionics: !avionics })}>Avionics · {avionics ? "On" : "Off"}</button>
            <button className={key} disabled={review} onClick={() => step(20)}>Advance 1 s</button>
            <button className={key} disabled={review} onClick={() => step(100)}>Advance 5 s</button>
            <output className="ml-auto text-sm text-text-dim">Paused · {(state.model.tick / 20).toFixed(2)} s</output>
          </div>
          <button className={key + " w-full lg:hidden"} onClick={() => {
            panel.current?.focus({ preventScroll: true });
            panel.current?.scrollIntoView({ block: "start" });
          }}>Return to panel</button>
        </div>
      </div>
    </main>
  );
}
createRoot(document.getElementById("fixture")!).render(<Fixture />);

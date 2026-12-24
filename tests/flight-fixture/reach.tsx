import { useState } from "react";
import { createRoot } from "react-dom/client";
import { FlightRoom, type FlightControls, type FlightLesson } from "@/app/practice/flight/FlightRoom";
import { ReachDeck } from "@/app/practice/flight/reach/ReachDeck";
import {
  cockpitSeat, commandCockpit, releaseCockpit, startCockpit, stepCockpit,
  type CockpitCommand, type CockpitSeat, type CockpitState,
} from "@/app/practice/flight/cockpit/model";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import type { PanelReading } from "@/lib/practice/flight/interior/panel";
import { changeCom } from "@/lib/practice/flight/com";
import { createSession, parked, stepMs, type Model } from "@/lib/practice/flight/session";
import { sample } from "./interior/bench";

type View = { seat: SeatSnapshot; settings: CockpitSeat; recent: readonly CockpitCommand[] };
type World = {
  cockpit: CockpitState; view: View; instruments: PanelReading; mainMs: number; radioMs: number;
};
type Controls = FlightControls<View, CockpitCommand>;

// A fixed ramp fixture until the complete instrument model is available.
// Use trainer.md response times. The scene needs a fresh frame only when a
// displayed sample changes, even as the underlying 50 ms clock continues.
const lag = (last: number | null, value: number, tau: number) =>
  last === null ? value : last + (value - last) * (1 - Math.exp(-stepMs / (1000 * tau)));
const same = <T extends object>(a: T, b: T) => (Object.keys(a) as (keyof T)[]).every(k => a[k] === b[k]);

function project(w: World, tick: number): World {
  const settings = cockpitSeat(w.cockpit);
  const { seat } = w.view;
  const p = w.instruments;
  const indications = {
    ...p, rpm: Math.round(p.rpm), oilPsi: Math.round(p.oilPsi),
    fuelL: p.fuelL === null ? null : Math.round(p.fuelL * 10) / 10,
    flapsDeg: p.flapsDeg === null ? null : Math.round(p.flapsDeg * 10) / 10,
  };
  const frame = same(seat.controls, settings.controls) && same(seat.indications, indications)
    ? seat : { ...seat, controls: settings.controls, indications, tick };
  return { ...w, view: { ...w.view, seat: frame, settings } };
}

function advance(w: World, tick: number): World {
  const { state: cockpit } = stepCockpit(w.cockpit);
  const { systems: s } = cockpit;
  const mainMs = s.mainPowered ? Math.min(1000, w.mainMs + stepMs) : 0;
  const radioMs = s.avionicsPowered ? Math.min(1000, w.radioMs + stepMs) : 0;
  const ready = mainMs === 1000;
  const p = w.instruments;
  const instruments: PanelReading = {
    ...p,
    rpm: lag(p.rpm, s.engineRpm, 0.4), oilPsi: lag(p.oilPsi, s.oilPsi, 2),
    fuelL: ready ? lag(p.fuelL, s.fuelL, 0.5) : null,
    flapsDeg: ready ? lag(p.flapsDeg, s.flapsDeg, 0.5) : null,
    pitchDeg: ready ? 0 : null, bankDeg: ready ? 0 : null, headingMagDeg: ready ? 87 : null,
    turnRateDegPerSec: ready ? 0 : null, volts: s.busV || null, alternatorWarning: !!s.alternatorWarning,
    com: p.com.powered === (radioMs === 1000) ? p.com : changeCom(p.com, { kind: "power", powered: radioMs === 1000 }),
  };
  return project({ ...w, cockpit, instruments, mainMs, radioMs }, tick);
}

function fixture(preset: "Cold" | "Ready"): Model<World, CockpitCommand> {
  const seat = sample(preset);
  const cockpit = startCockpit(preset === "Cold" ? "cold" : "ready");
  const ms = preset === "Cold" ? 0 : 1000;
  return {
    ...parked,
    world: { cockpit, view: { seat, settings: cockpitSeat(cockpit), recent: [] },
      instruments: seat.indications, mainMs: ms, radioMs: ms },
    release: w => project({ ...w, cockpit: releaseCockpit(w.cockpit) }, w.view.seat.tick),
    change(w, action, tick) {
      if (action.source === "step") return { world: advance(w, tick) };
      if (action.source !== "pilot") return { world: w };
      const c = action.command;
      const next = commandCockpit(w.cockpit, c, 0);
      if (!next) return { world: w, suspend: true };
      return {
        world: { ...w, cockpit: next, view: { ...w.view, recent: [...w.view.recent.slice(-31), c] } },
        evidence: c.kind === "handoff" && next.assist !== w.cockpit.assist ? [{
          source: "pilot", kind: "handoff", entity: "yoke", data: { owner: c.yoke, axes: "pitch,roll" },
        }] : [],
      };
    },
  };
}

function ViewSlot({ seat: { seat, settings, recent }, input }: Controls) {
  return <div data-commands={JSON.stringify(recent)}>
    <ReachDeck seat={seat} settings={settings} input={input} />
  </div>;
}

function Note({ editing, edit, cancel }: Controls) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-text-dim">
      Stationary bench · No radio link
      {editing ? <>
        <label>Note <input className="min-h-11 rounded bg-surface px-2" maxLength={100} /></label>
        <button className="min-h-11 px-2" onClick={cancel}>Discard note</button>
      </> : <button className="min-h-11 rounded border border-border-strong px-2" onClick={edit}>Type a note</button>}
    </div>
  );
}
function Fixture() {
  const [preset, choose] = useState<"Cold" | "Ready">("Ready");
  const lesson: FlightLesson<World, CockpitCommand, never, View> = {
    title: "Trainer A · West ramp", retryFromEntry: true,
    briefing: "Stationary controls rehearsal. No motion, radio link or checklist.",
    illustration: <div className="flex flex-wrap gap-2">
      {(["Cold", "Ready"] as const).map(id => (
        <button key={id} onClick={() => choose(id)} aria-pressed={preset === id}
          className="min-h-11 rounded-md border border-border-strong px-3 aria-pressed:text-accent-bright">{id}</button>
      ))}
    </div>,
    start: id => createSession(id, fixture(preset)), observe: w => w.view,
    slots: { view: ViewSlot, radio: Note, review: ({ seat }) => <p>Stopped at {Math.round(seat.seat.indications.rpm)} rpm.</p> },
  };
  return <FlightRoom lesson={lesson} />;
}

const viewport = document.createElement("meta");
viewport.name = "viewport";
viewport.content = "width=device-width,initial-scale=1";
document.head.append(viewport);
createRoot(document.getElementById("fixture")!).render(<Fixture />);

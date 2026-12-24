// A separate mid-flight entry. The room owns elapsed time, input and retry.
// Nothing here can assign a clearance, transfer control or load a route.
import { overDam } from "../airwork/flight";
import { startCockpit, type CockpitCommand } from "../cockpit";
import { changeCom } from "../com";
import { workload } from "../workload";
import { steady } from "../workload/scan";
import type { InstrumentCommand } from "../indications";
import { adjust, instruments, pilotControl, release, stepAirborne, type Plane } from "../outboundPhase/aircraft";
import { createSession, type Model } from "../session";
import { issue, noteLimit, submitted, type Draft, type Note, type Trial } from "./report";
import { advanceStation, exchange, horizon, key, startStation, targets, type Call, type Station } from "./station";

export { blank, items, labels, line, noteLimit, type Draft, type Item, type Note, type Trial } from "./report";
export { atis, working, tower } from "./station";

type World = Readonly<{
  trial: Trial;
  plane: Plane;
  station: Station;
  notes: readonly Note[];
  wingsAt: number | null;
  stop: string | null;
}>;

export type Command = CockpitCommand | Call
  | { kind: "instrument"; action: InstrumentCommand }
  | { kind: "copy"; draft: Draft; deferred: boolean; version: number }
  | { kind: "wingsLevel" };

export function airborneStart(trial: Trial): Plane {
  const flight = overDam();
  const { indications, indications: { stack } } = flight;
  const com = trial === "single" ? changeCom(stack.com, { kind: "receiver", com: 2, available: false }) : stack.com;
  const sample = { ...flight, indications: { ...indications, stack: { ...stack, com } } };
  return {
    vehicle: { mode: "air", sample }, manual: { ...startCockpit("ready").manual, parkingBrake: false },
    assist: null, look: 0, pending: {}, enteredAt: null, rollAt: null, releaseAt: null,
    turning: false, leveling: false, reject: false, limited: false,
  };
}

function pilot(w: World, c: Command, tick: number): World {
  const { plane, station, notes } = w;
  switch (c.kind) {
    case "control": case "handoff": {
      const next = pilotControl(plane, c);
      return next ? { ...w, plane: next } : { ...w, stop: "Unsupported control input." };
    }
    case "wingsLevel":
      return plane.manual.roll ? w : { ...w, plane: { ...plane, leveling: !plane.leveling } };
    case "instrument":
      return { ...w, plane: adjust(plane, c.action) };
    case "call": {
      const next = key(station, c, tick, plane.vehicle.sample.indications.stack.com);
      return next === station ? w : { ...w, station: next };
    }
    case "copy": {
      if (station.firstTower || notes.length !== c.version || notes.length >= noteLimit) return w;
      const note = submitted(c.draft, c.deferred, tick);
      return note ? { ...w, notes: [...notes, note] } : w;
    }
  }
}

function advance(w: World, tick: number): World {
  const v = w.plane.vehicle;
  if (v.mode !== "air") return { ...w, stop: "Flight sample unavailable." };
  const { plane, limit } = stepAirborne(w.plane, v.sample, true);
  const next = plane.vehicle;
  if (next.mode !== "air" || next.sample.tick !== tick) {
    return { ...w, stop: (limit ?? "Model limit") + " · Last complete sample shown." };
  }
  const { air, indications } = next.sample;
  const { station, contact } = advanceStation(w.station, w.trial, tick, indications.stack.com, air);
  const stop = limit ?? (contact ? "First Tower transmission ended. Check delivery in review."
    : tick >= horizon ? "Cruise window ended. Check unfinished work in review." : null);
  const applied = w.plane.leveling && next.sample.controls.roll !== 0;
  const wingsAt = w.wingsAt ?? (applied ? tick : null);
  return { ...w, plane, station, stop, wingsAt };
}

const change: Model<World, Command>["change"] = (world, action, tick) => {
  if (world.stop) return { world, suspend: true };
  if (action.source === "model") return { world };
  if (action.source === "pilot") {
    const next = pilot(world, action.command, tick);
    return { world: next, suspend: !!next.stop, evidence: next === world ? [] : [
      { source: "pilot", kind: action.command.kind, entity: "own" },
    ] };
  }
  const next = advance(world, tick);
  return { world: next, suspend: !!next.stop };
};

export function startPreparation(run: string, trial: Trial = "cruise") {
  return createSession<World, Command, never>(run, {
    scenario: "alder-bend", revision: 1, content: "arrival-prep-" + trial, contentRevision: 1, seed: 1,
    world: { trial, plane: airborneStart(trial), station: startStation(), notes: [], stop: null, wingsAt: null },
    release: w => ({ ...w, plane: release(w.plane) }), change,
  });
}

export function observePreparation({ plane, station, notes, stop }: World) {
  const { air, busy, turn, firstTower } = station;
  const keyed = air.pending.find(s => s.transmission.kind === "pilot")?.transmission;
  const calls = station.log.flatMap(d => d.transmission.kind === "pilot" ? [d.transmission] : []);
  return {
    ...instruments(plane), leveling: plane.leveling, targets: targets(air.tick),
    captions: air.history, busy, turn, keyed, calls, notes, firstTower, stop,
  };
}
export type Seat = ReturnType<typeof observePreparation>;

// A voluntary retry point in the short quiet stretch before the traffic
// call. The room supplies its normal queue, draft and history checks.
export function practiceCruise({ station, plane, stop }: World) {
  const { tick, pending } = station.air;
  if (stop || tick < 840 || tick >= 960 || pending.some(p => p.transmission.kind === "pilot")) return null;
  const { settings, reading } = instruments(plane);
  return steady({ settings, reading, leveling: plane.leveling }) ? "quiet cruise" : null;
}

// Detached review, as of the *start* of first Tower transmission. Hearing
// more ATIS while transmitting cannot improve the copy taken into contact.
export function reviewPreparation({ plane, station, trial, notes, wingsAt }: World) {
  const { air, log, firstTuned, firstMonitor, firstStaged, firstTower } = station;
  const tick = firstTower ?? air.tick;
  const current = issue(trial, tick);
  const through = firstTower === null ? air.tick : firstTower - 1;
  const received = log.filter(d => d.receipt.status === "received" && d.end - 1 <= through
    && d.transmission.kind === "weather");
  const atis = received.filter(d => d.transmission.kind === "weather" && d.transmission.revision === current.revision);
  const handoff = exchange(log, through);
  const heard = current.lines.map((_, i) => {
    const d = atis.find(d => d.transmission.kind === "weather" && d.transmission.line === i);
    return d ? d.end - 1 : null;
  });
  return {
    tick, firstTuned, firstMonitor, firstStaged, firstTower,
    firstReceived: received[0] ? received[0].end - 1 : null,
    current, heard, saved: notes.at(-1), ...handoff,
    work: workload({ station, current, heard, notes, trial, wingsAt, through, reply: handoff.reply }),
    working: log.filter(d => d.transmission.kind !== "weather" && d.transmission.kind !== "overlap"),
    flight: { tick: air.tick, fuelL: plane.vehicle.sample.systems.fuelL },
  };
}
export type Comparison = ReturnType<typeof reviewPreparation>;

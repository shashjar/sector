// Verifier only. Continue from the actual cross-country cockpit at West.
// Every radio receipt, foot of movement and fuel sample is computed.
import { Pilot } from "../crossCountry/replay";
import type { ControlAction } from "../input";
import { reference, type RampCommand, type RampEvent } from "../rampPhase";
import { stops } from "../runup";
import type { Due } from "../session";
import { beginTurnaround, changeTurnaround, observeTurnaround, readyAtBravo, type Bravo, type Repetition } from "./ground";

export function westWitness() {
  const pilot = new Pilot();
  pilot.viaduct();
  pilot.continue();
  pilot.quarry();
  pilot.echo();
  pilot.west();
  const home = pilot.alder.home;
  if (!home || pilot.session.pending.length || pilot.session.commands.length
    || home.aircraft.tick !== pilot.tick) throw new Error("Incomplete West stop");
  return home;
}

function control(...actions: ControlAction[]): RampCommand {
  return { kind: "control", frame: { source: "keyboard", actions } };
}

const throttle = (value: number) => control({ kind: "set", control: "throttle", value });
const parking = (value: boolean) => control({ kind: "set", control: "parkingBrake", value });
const brake = control({ kind: "hold", control: "brake", value: 1 });
const release = control({ kind: "release", control: "brake" });

export function bravoWitness(route: Repetition, home = westWitness(), observe?: (w: Bravo) => void) {
  let tick = home.aircraft.tick;
  const first = beginTurnaround(home, route, tick + 1);
  if (typeof first === "string") throw new Error(first);
  let w: Bravo = first;
  let pending: Due<RampEvent>[] = [];
  function apply(action: Parameters<typeof changeTurnaround>[1]) {
    const result = changeTurnaround(w, action, tick, () => { throw new Error("Unexpected random draw"); });
    w = result.world;
    if (result.suspend) throw new Error(tick + " " + w.ramp.limit);
    if (result.schedule) pending.push(...result.schedule);
  }
  function run(count: number, ...commands: RampCommand[]) {
    for (let i = 0; i < count; ++i) {
      tick++;
      for (const due of pending.filter(d => d.tick === tick)) apply({ source: "model", event: due.event });
      pending = pending.filter(d => d.tick > tick);
      if (!i) for (const command of commands) apply({ source: "pilot", command });
      apply({ source: "step" });
      observe?.(w);
    }
  }
  run(1); // The transition itself owns this interval.
  taxiToBravo({ run, current: () => w });
  if (pending.length || !readyAtBravo(w)) throw new Error("Missing measured Bravo hold at " + tick);
  return w;
}

// Start after the parent has committed the transition step. The same
// inputs can be submitted to a single-session host or tested in isolation.
export function taxiToBravo({ run, current }: {
  run: (ticks: number, ...commands: RampCommand[]) => void;
  current: () => Bravo;
}) {
  const seat = () => observeTurnaround(current());
  const tick = () => current().ramp.track.tick;
  function call(text: string) {
    run(1, { kind: "call", text, turn: seat().ground.turn });
    for (let i = 0; i < 800; i++) {
      const { ground, pilot } = current().ramp.station.ground.pending;
      if (!ground && !pilot) return;
      run(1);
    }
    throw new Error("Missing Ground response");
  }

  run(1, parking(true), control({ kind: "set", control: "flapsDeg", value: 0 }),
    control({ kind: "set", control: "trim", value: 0 }));
  call("Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.");
  call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.");
  run(1, { kind: "sketch", turn: seat().ground.turn, attempt: reference("G1") });
  run(200, parking(false), throttle(.3));
  run(7200, throttle(.1));
  run(158, { kind: "turn", active: true });
  run(424);
  run(50, throttle(0), brake);
  run(1, release, parking(true));
  run(1, { kind: "beginRunup" });
  for (const check of ["brake", "configuration", "area", "brief"] as const) {
    run(1, { kind: "runup", action: { kind: "record", check, tick: tick() } });
  }
  for (const stop of stops) run(1, { kind: "runup", action: { kind: "move", stop } });
  run(1, { kind: "runup", action: { kind: "record", check: "controls", tick: tick() } });
  run(1, throttle(.5));
  run(99, { kind: "runup", action: { kind: "defer" } });
  run(1, { kind: "runup", action: { kind: "record", check: "power", tick: tick() } });
  run(100, throttle(0));
  run(1, { kind: "runup", action: { kind: "record", check: "idle", tick: tick() } });
  run(1, { kind: "decision", decision: "continue" });
  run(200, parking(false), throttle(.3));
  run(276, throttle(.1));
  run(50, throttle(0), brake);
  run(1, release);
}

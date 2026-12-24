// Standalone stepped and continuous bench. SEC-068 instead passes its own
// committed samples to observeRunup. Never run two aircraft clocks.
import { routeCom } from "../com";
import { field, services, weather } from "../fixtures/localLesson";
import { instrumentSeat, panelReading, startIndications, stepIndications } from "../indications";
import type { SeatSnapshot } from "../interior/seat";
import { createSession, frame, parked, pause, resume, stepMs, submit, type Evidence, type Model } from "../session";
import { startSurface, stepSurface } from "../surface";
import { runningSystems, stepSystems } from "../systems";
import { prepareWeather } from "../weather";
import {
  beginRunup, directions, interruptRunup, observeRunup, onPad, recordRunup, stops,
  type Axes, type Changed, type CheckAction, type Direction, type Runup,
} from ".";

const conditions = prepareWeather({ startUtcSec: 0, issues: [{ tick: 0, conditions: weather }] });
if (!conditions.ok) throw new Error("Missing bench conditions");
const calm = conditions.timeline[0];
const centered: Axes = { pitch: 0, roll: 0, rudder: 0 };

type Input = { kind: "throttle"; value: number } | { kind: "parkingBrake" | "avionics"; value: boolean }
  | { kind: "move"; stop: Direction };
export type Command = Input | CheckAction;
export type Variation = "steady" | "interrupted";
type World = Readonly<{
  drill: Runup;
  // Only the first change from idle carries the scripted attention cue.
  aired: boolean;
  input?: Readonly<{ throttle?: number; parkingBrake?: boolean; avionics?: boolean; move?: Direction }>;
  changed?: readonly Changed[];
}>;
type BenchModel = Model<World, Command>;

function initial(): World {
  const systems = runningSystems();
  const [eastM, northM] = field.points.runup;
  const surface = { ...startSurface(), eastM, northM, headingTrueDeg: 0 };
  const instruments = startIndications({
    tick: 0, weather: calm, systems, motion: { kind: "surface", ...surface, curvatureRadPerM: 0 },
  });
  return {
    drill: beginRunup({ tick: 0, systems, surface, instruments, axes: centered, trim: 0, pilot: true }),
    aired: false,
  };
}

function physicalStep({ drill, aired, input, changed }: World): World {
  const old = drill.current;
  const { move, parkingBrake, ...changes } = input ?? {};
  const { state: systems, drive } = stepSystems(old.systems, changes);
  let axes = centered;
  if (move && systems.controls.throttle === 0 && parkingBrake !== false) {
    const [axis, value] = directions[move];
    axes = { ...centered, [axis]: value };
  }
  const surface = stepSurface(old.surface, {
    drive, rudder: axes.rudder, brake: 0, setParkingBrake: parkingBrake,
  });
  if (!surface.ok || !onPad(surface.sweep)) {
    return { drill: { ...drill, limit: surface.ok ? "pad" : "gap" }, aired };
  }
  const tick = old.tick + 1;
  const instruments = stepIndications(old.instruments, {
    tick, weather: calm, systems,
    motion: { kind: "surface", ...surface.state, curvatureRadPerM: surface.sweep.curvatureRadPerM },
  });
  const next = observeRunup(drill, {
    tick, systems, surface: surface.state, instruments, axes, trim: 0, pilot: true,
  }, surface.sweep, changed);
  const cue = !aired && systems.controls.throttle > 0;
  const heard = cue && routeCom(instruments.stack.com).receive.some(r => r.channelKHz === services.ground.channelKHz);
  return { drill: heard ? interruptRunup(next) : next, aired: aired || cue };
}

function validInput(drill: Runup, input: Input) {
  const { surface, systems } = drill.current;
  switch (input.kind) {
    case "move": return stops.includes(input.stop) && surface.parkingBrake && surface.speedMps === 0
      && systems.controls.throttle === 0;
    case "parkingBrake": return typeof input.value === "boolean" && (!input.value || surface.speedMps === 0);
    case "throttle": return Number.isFinite(input.value) && input.value >= 0 && input.value <= 1;
    case "avionics": return typeof input.value === "boolean";
    default: return false;
  }
}

const change: BenchModel["change"] = (world, action) => {
  if (action.source === "pilot") {
    const c = action.command;
    const entity = c.kind === "record" ? c.check : c.kind === "move" ? c.stop : c.kind;
    let next = world;
    if (c.kind === "defer" || c.kind === "record") {
      if (c.kind === "defer" || !world.input) {
        const drill = recordRunup(world.drill, c);
        if (drill !== world.drill) next = { ...world, drill };
      }
    } else if (validInput(world.drill, c)) {
      const key = c.kind, value = c.kind === "move" ? c.stop : c.value;
      const prior = world.input?.[key];
      const source: Changed = key === "parkingBrake" ? "brake" : key === "avionics" ? "configuration"
        : key === "throttle" ? "power" : "controls";
      const changed = prior !== undefined && prior !== value ? [...(world.changed ?? []), source] : world.changed;
      next = { ...world, changed, input: { ...world.input, [key]: value } };
    }
    return {
      world: next, evidence: [{ source: "pilot", kind: c.kind, entity,
        data: { accepted: next !== world, value: "value" in c ? c.value : null } }],
    };
  }
  const next = physicalStep(world), evidence: Evidence[] = [];
  if (next.drill.callTick !== world.drill.callTick) evidence.push({ source: "radio", kind: "cue", entity: "own" });
  if (next.drill.firstMotion !== world.drill.firstMotion) evidence.push({ source: "aircraft", kind: "motion", entity: "own" });
  if (next.drill.limit) evidence.push({ source: "aircraft", kind: next.drill.limit, entity: "own" });
  return { world: next, evidence, suspend: !!next.drill.limit };
};

export function runupSession(variation: Variation) {
  const ready = initial();
  // The interrupted snapshot starts one committed tick after a fictional
  // full-demand input. A live attempt never moves the lever on its own.
  const world = variation === "steady" ? ready : physicalStep({ ...ready, input: { throttle: 1 } });
  const model: BenchModel = {
    ...parked, world, tick: world.drill.current.tick, content: "runup-" + variation, change,
    release: ({ drill, aired }) => ({ drill: { ...drill, current: { ...drill.current, axes: centered } }, aired }),
  };
  return createSession("runup", model);
}
export type Bench = ReturnType<typeof runupSession>;

/** One deliberate pulse or time step. Paused benches have no wall-clock
 * anchor and credit no control until a physical observation actually commits. */
export function advanceBench(s: Bench, ticks: number, command?: Command): Bench {
  if (s.status !== "paused" || !Number.isInteger(ticks) || ticks < 1 || ticks > 100 || s.world?.drill.limit) return s;
  let active = resume(s, 0);
  if (command) {
    const result = submit(active, active.ticket, command);
    if (!result.session) return s;
    active = result.session;
  }
  for (let i = 1; i <= ticks && active.status === "running"; i++) active = frame(active, i * stepMs);
  return pause(active);
}

export function runupSeat({ current }: Runup): SeatSnapshot | null {
  const { surface, systems, axes, tick, trim, instruments } = current;
  const indications = panelReading(instrumentSeat(instruments));
  return indications && {
    tick, indications, weather: calm,
    pose: { positionM: [surface.eastM, surface.northM, 0], headingTrueDeg: surface.headingTrueDeg, bankDeg: 0, pitchDeg: 0 },
    controls: { ...systems.controls, ...axes, parkingBrake: surface.parkingBrake, brake: 0, ptt: false, trim },
  };
}

import { instrumentSeat, panelReading } from "../indications";
import type { SeatSnapshot } from "../interior/seat";
import { stepMs } from "../session";
import { climbSnapshot, identify, startPattern, stepPattern, type Input, type Pattern } from ".";
import { conditions, descent, initial, type Scenario } from "./fixtures";
import { runwayPicture } from "./geometry";

const hz = 1000 / stepMs;
const times = {
  enter: 160, left: 304, descend: 10 * hz, ten: 10 * hz, five: 5 * hz, one: hz, half: hz / 2,
  flare: 3 * hz, go: 2 * hz, climb: 8 * hz, release: 8 * hz,
} as const;
type Stroke = keyof typeof times;
export type Choice = Stroke | "complete";
export type Decision = Readonly<{ choice: Choice; before: Pattern; after: Pattern }>;
export type Drill = Readonly<{
  scenario: Scenario;
  plane: Pattern;
  decisions: readonly Decision[];
  path: readonly (readonly [number, number])[];
}>;

// A scheduled observation can interrupt a bank stroke. Only explicit
// completion flies the remaining inputs. The bank itself is never reset.
function interrupted(d: Drill) {
  const last = d.decisions.at(-1);
  if (!last || last.choice !== "enter" && last.choice !== "left") return null;
  const from = d.plane.flight.tick - last.before.flight.tick;
  return from < times[last.choice] ? { stroke: last.choice, from } : null;
}
export function duration(d: Drill, choice: Choice) {
  if (choice !== "complete") return times[choice] / hz;
  const turn = interrupted(d);
  return turn ? (times[turn.stroke] - turn.from) / hz : 0;
}

export function open(scenario: Scenario): Drill {
  const flight = initial(scenario);
  const result = startPattern(flight, conditions(scenario, 0));
  if (!result.ok) throw new Error(result.reason);
  const [x, y] = flight.air.positionM;
  return { scenario, plane: result.state, decisions: [], path: [[x, y]] };
}

export function finish({ plane, decisions }: Drill) {
  if (plane.end) return plane.end.kind;
  if (plane.going && plane.flight.tick >= plane.going.tick + 10 * hz) {
    return climbSnapshot(plane) ? "climbing" : "unresolved";
  }
  if (decisions.length >= 120 || plane.flight.tick >= 360 * hz) return "boundary";
  return null;
}

export function choices(d: Drill): Choice[] {
  if (finish(d)) return [];
  if (d.plane.going) return ["climb", "release"];
  if (interrupted(d)) return ["complete", "go"];
  const out: Choice[] = ["ten", "five", "one", "half"];
  if (d.scenario === "circuit" || d.scenario === "north") out.push("enter", "left", "descend");
  return [...out, "flare", "go"];
}

export function report(d: Drill, runway: string | null) {
  return finish(d) ? d : { ...d, plane: identify(d.plane, runway) };
}

// A fixed yoke stroke, independent of position, heading or the desired
// flight path. Enter and Left apply one second of roll, a neutral hold,
// then one second of opposite roll. Neither stroke seeks a target heading.
function request(plane: Pattern, choice: Stroke, index: number): Input {
  const { controls, systems } = plane.flight;
  const input = {
    throttle: systems.controls.throttle, trim: controls.trim, rudder: 0, roll: 0, pitch: 0,
    flapsDeg: systems.controls.flapsDeg,
  };
  switch (choice) {
    case "enter": case "left": {
      const sign = choice === "enter" ? 1 : -1;
      return { ...input, roll: index < hz ? sign : index >= times[choice] - hz ? -sign : 0 };
    }
    case "descend": return { ...input, ...descent };
    case "flare": return { ...input, throttle: 0.1, pitch: 0.6 };
    case "go": return { ...input, throttle: 1, pitch: 0.4, goAround: true };
    case "climb": return { ...input, pitch: 0.4 };
    default: return input;
  }
}

export function decide(d: Drill, choice: Choice): Drill {
  if (!choices(d).includes(choice)) return d;
  let plane = d.plane;
  const path = [...d.path];
  const { stroke, from } = choice === "complete" ? interrupted(d)! : { stroke: choice, from: 0 };
  for (let i = from; i < times[stroke]; i++) {
    const tick = plane.flight.tick + 1;
    const scene = conditions(d.scenario, tick);
    const observation = scene !== conditions(d.scenario, tick - 1);
    plane = stepPattern(plane, request(plane, stroke, i), scene);
    const stop = plane.end || tick >= 360 * hz || (!plane.going && observation)
      || (plane.going && tick >= plane.going.tick + 10 * hz);
    if (stop || tick % hz === 0 || i === times[stroke] - 1) {
      const [x, y] = plane.end?.kind === "intersection" ? plane.end.contact.sample.positionM : plane.flight.air.positionM;
      path.push([x, y]);
    }
    if (stop) break;
  }
  return { ...d, plane, path, decisions: [...d.decisions, { choice, before: d.plane, after: plane }] };
}

export function timeOf({ end, flight }: Pattern) {
  return (flight.tick + (end?.kind === "intersection" ? end.contact.airFraction : 0)) / hz;
}

export function view(d: Drill) {
  const { plane } = d;
  const { flight, end } = plane;
  const { tick, weather, controls, systems } = flight;
  const p = panelReading(instrumentSeat(flight.indications));
  const contact = end?.kind === "intersection" ? end.contact : null;
  const air = contact?.sample ?? flight.air;
  const seat: SeatSnapshot | null = p && {
    tick, weather, indications: p,
    pose: { positionM: air.positionM, headingTrueDeg: air.headingTrueDeg, pitchDeg: air.pitchDeg, bankDeg: air.bankDeg },
    controls: { ...systems.controls, pitch: controls.pitch, roll: controls.roll, trim: controls.trim,
      rudder: controls.rudder, brake: 0, parkingBrake: false, ptt: false },
  };
  return {
    seat, p, picture: runwayPicture(air), contact, end: finish(d), reason: end?.reason,
    time: timeOf(plane), bank: air.bankDeg,
    route: plane.route, identified: plane.identified, permission: plane.permission,
    traffic: plane.traffic, going: plane.going, slow: air.slow, highAlpha: air.highAlpha,
  };
}

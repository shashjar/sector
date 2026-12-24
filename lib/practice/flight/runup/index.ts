// Original Trainer A observation card. This is the already-running fixture
// in docs/product/flight/trainer.md, independent of the disputed start item.
import { beginChecklist, changeChecklist, observeChecklist, status, type Attempt, type Card } from "../checklists";
import { field, trainer } from "../fixtures/localLesson";
import type { Indications } from "../indications";
import { stepMs } from "../session";
import { stepSurface, surfaceAt, sweptBounds, type SurfaceState, type SurfaceSweep } from "../surface";
import type { TrainerSystems } from "../systems";

const card: Card = {
  title: "Run-up study", aircraft: "Trainer A", revision: "1", source: "Trainer A bench", section: "Bravo pad",
  items: [
    { title: "Parking handle", kind: "setting", source: "parkingBrake", target: true },
    { title: "Configuration", kind: "setting", source: "avionics", target: true },
    { title: "Idle reading", kind: "indication", source: "rpm", target: trainer.ready.engineRpm },
    { title: "Space behind", kind: "report", target: "I considered the area behind" },
    { title: "Brief", kind: "report", target: "I briefed a reject, loss of power and who flies" },
  ],
};
export const checks = ["brake", "configuration", "controls", "power", "idle", "area", "brief"] as const;
export type Check = typeof checks[number];
const row = { brake: 0, configuration: 1, idle: 2, area: 3, brief: 4 } as const;
export const directions = {
  push: ["pitch", -1], pull: ["pitch", 1], left: ["roll", -1], right: ["roll", 1],
  leftPedal: ["rudder", -1], rightPedal: ["rudder", 1],
} as const;
export type Direction = keyof typeof directions;
export const stops = Object.keys(directions) as Direction[];
export type Axes = Readonly<{ roll: number; pitch: number; rudder: number }>;
export type Sample = Readonly<{
  tick: number;
  systems: TrainerSystems;
  surface: SurfaceState;
  instruments: Indications;
  axes: Axes;
  trim: number;
  pilot: boolean;
}>;
export type Runup = Readonly<{
  origin: SurfaceState;
  current: Sample;
  sheet: Attempt;
  travel: readonly Direction[];
  verifiedControls: boolean;
  // Review-only provenance. Matching numbers alone cannot establish that
  // a checked indication was live, even if it is live again at the end.
  support: Readonly<{ configuration: boolean; idle: boolean }>;
  power: Readonly<{ tick: number; rpm: number; oilPsi: number; returned: boolean; supported: boolean }> | null;
  held: boolean;
  distanceM: number;
  firstMotion: number | null;
  call: "quiet" | "pending" | "deferred";
  callTick: number | null;
  limit: "pad" | "gap" | null;
}>;
export type CheckAction =
  | { kind: "record"; check: Check; tick: number }
  | { kind: "defer" };
export type Decision = "continue" | "discontinue";
export type Changed = "brake" | "configuration" | "power" | "controls";

const round = (n: number | null) => Number.isFinite(n) && n !== null ? Math.round(n) : null;
export function observed({ surface, systems, instruments }: Sample) {
  const { gauges, volts } = instruments;
  return {
    parkingBrake: surface.parkingBrake, avionics: systems.controls.avionics, volts,
    throttle: systems.controls.throttle, speedMps: surface.speedMps,
    rpm: round(gauges.rpm.value), oilPsi: round(gauges.oilPsi.value), flaps: round(gauges.flapsDeg.value),
  };
}

export function onPad(sweep: SurfaceSweep) {
  const [w, s, e, n] = sweptBounds(sweep);
  const [west, south, east, north] = field.runupPad;
  return w >= west && s >= south && e <= east && n <= north;
}

function onStation({ surface }: Sample) {
  if (surface.speedMps !== 0 || surface.pitchDeg !== 0) return false;
  // Only query the validated stationary footprint. Do not commit this probe,
  // align the aircraft or move it to the demonstration point.
  const probe = stepSurface(surface, { drive: 0, rudder: 0, brake: 0 });
  return probe.ok && onPad(probe.sweep);
}
const sameCenter = (s: Sample) => s.instruments.positionM[0] === s.surface.eastM
  && s.instruments.positionM[1] === s.surface.northM;
const neutral = (a: Axes) => a.roll === 0 && a.pitch === 0 && a.rudder === 0;

export function beginRunup(current: Sample): Runup {
  if (!onStation(current) || !sameCenter(current) || !Number.isSafeInteger(current.tick) || current.tick < 0
    || current.instruments.tick !== current.tick || current.systems.engine.kind !== "running"
    || !neutral(current.axes)) throw new RangeError("Run-up needs a stopped, running Trainer A at the Bravo pad");
  // This is an observation exercise only. No memory judgments are created.
  const sheet: Attempt = { ...beginChecklist(card, observed(current)), stage: "check" };
  return {
    origin: { ...current.surface }, current, sheet, travel: [], verifiedControls: false, power: null,
    support: { configuration: false, idle: false },
    held: false, distanceM: 0, firstMotion: null,
    call: "quiet", callTick: null, limit: null,
  };
}

function configured(s: Sample) {
  const c = s.systems.controls, p = observed(s);
  return c.battery && c.alternator && c.avionics && c.ignition === "run" && c.fuelValve
    && c.mixture === "run" && c.flapsDeg === 0 && s.trim === 0 && p.flaps === 0 && p.volts === 28
    && s.instruments.stack.com.powered && !s.instruments.warning;
}

function loaded(s: Sample) {
  const p = observed(s);
  return p.parkingBrake && p.speedMps === 0 && p.throttle === 0.5 && p.rpm === 1650 && p.oilPsi === 55;
}

// Do not hint at a hidden fault during a pilot comparison. A matching number
// alone is insufficient evidence in the stopped review.
function fresh(s: Sample) {
  const { rpm, oilPsi } = s.instruments.gauges;
  return [rpm, oilPsi].every(g => g.tick === s.tick && !g.frozen)
    && rpm.target === s.systems.engineRpm && oilPsi.target === s.systems.oilPsi;
}

function freshConfig(s: Sample) {
  const flaps = s.instruments.gauges.flapsDeg;
  return !flaps.frozen && flaps.tick === s.tick && flaps.target === s.systems.flapsDeg
    && s.systems.flapsDeg === 0 && s.systems.busV === 28 && s.systems.avionicsPowered;
}

function idle(s: Sample) {
  const p = observed(s);
  return p.throttle === 0 && p.rpm === 750 && p.oilPsi === 50;
}

// A radio interruption leaves the airplane and the check at their current
// settings. It represents a delivered cue only, never an instruction or reply.
export function interruptRunup(s: Runup): Runup {
  if (s.limit || s.call === "pending") return s;
  return { ...s, sheet: changeChecklist(s.sheet, { kind: "pause" }), call: "pending", callTick: s.current.tick };
}

function continuous(a: SurfaceState, b: SurfaceState) {
  return a.eastM === b.eastM && a.northM === b.northM && a.speedMps === b.speedMps
    && a.headingTrueDeg === b.headingTrueDeg && a.pitchDeg === b.pitchDeg;
}

/** One committed observation. Supply intermediate changes too when a control
 * moves away and back before one snapshot. A missing sweep cannot prove hold. */
export function observeRunup(s: Runup, current: Sample, sweep: SurfaceSweep, changed: readonly Changed[] = []): Runup {
  if (s.limit) return s;
  if (current.tick !== s.current.tick + 1 || current.instruments.tick !== current.tick || !sameCenter(current)
    || !sweep || !Number.isFinite(sweep.distanceM) || sweep.distanceM < 0
    || sweep.durationSec !== stepMs / 1000 || !continuous(s.current.surface, sweep.start)
    || !continuous(current.surface, surfaceAt(sweep, 1).state)
    || current.surface.parkingBrake !== sweep.start.parkingBrake) return { ...s, limit: "gap" };
  if (!onPad(sweep)) return { ...s, limit: "pad" };
  const moved = sweep.distanceM > 0 || !continuous(s.origin, current.surface);
  const firstMotion = s.firstMotion ?? (moved ? current.tick : null);
  const p = observed(current), old = observed(s.current);
  const invalid: (keyof Attempt["observed"])[] = [];
  if (changed.includes("brake") || moved) invalid.push("parkingBrake");
  if (changed.includes("configuration") || configured(s.current) !== configured(current)) invalid.push("avionics");
  if (changed.includes("power") || p.throttle !== old.throttle || p.oilPsi !== old.oilPsi) invalid.push("rpm");
  const sheet = observeChecklist(s.sheet, p, invalid);

  let power = s.power;
  if (power) {
    // Preserve historical evidence through a monotonic return to idle,
    // whether by a single named input or by easing the lever back.
    if (firstMotion !== null || changed.includes("power") || changed.includes("brake")
      || !p.parkingBrake || p.rpm === null || p.oilPsi === null || current.systems.engine.kind !== "running"
      || p.throttle > old.throttle || (p.throttle === 0.5 && !loaded(current))) power = null;
    else if (!power.returned) power = { ...power, returned: p.throttle === 0, supported: power.supported && fresh(current) };
  }

  const sampling = !moved && current.pilot && p.parkingBrake && p.throttle === 0;
  const reset = !current.pilot || changed.includes("controls");
  const travel = reset ? [] : [...s.travel];
  if (sampling && !reset) for (const stop of stops) {
    const [axis, end] = directions[stop];
    if (current.axes[axis] === end && !travel.includes(stop)) travel.push(stop);
  }
  return {
    ...s, current, sheet, firstMotion, distanceM: s.distanceM + sweep.distanceM, travel, power,
    support: {
      configuration: s.support.configuration && freshConfig(current),
      idle: s.support.idle && fresh(current),
    },
    held: !moved && p.parkingBrake && p.throttle === 0.5 && !changed.includes("brake"),
    verifiedControls: !reset && neutral(current.axes) && s.verifiedControls,
  };
}

export function checkStatus(s: Runup, check: Check) {
  if (s.limit) return "Unavailable";
  switch (check) {
    case "controls":
      return s.verifiedControls ? "Verified" : s.travel.length === stops.length && neutral(s.current.axes) ? "Open" : "Incomplete";
    case "power":
      return s.power ? "Recorded" : s.firstMotion !== null ? "Movement"
        : s.held && loaded(s.current) ? "Open" : "Mismatch";
    case "configuration":
      if (!configured(s.current)) return observed(s.current).flaps === null ? "Unavailable" : "Mismatch";
      break;
    case "idle":
      if (observed(s.current).oilPsi === null) return "Unavailable";
      if (!idle(s.current) || !s.power?.returned) return "Incomplete";
      break;
  }
  return status(s.sheet, row[check]);
}

// The reusable card needs visible statuses and measured motion only.
// Withhold support bits, underlying targets and fault injections.
export function runupCard(s: Runup) {
  const { call, callTick, travel, distanceM, firstMotion, current } = s;
  const { surface, systems, pilot } = current;
  const status = Object.fromEntries(checks.map(key => [key, checkStatus(s, key)])) as
    Record<Check, ReturnType<typeof checkStatus>>;
  return {
    tick: current.tick, call, callTick, travel, status, distanceM, firstMotion,
    canSample: pilot && surface.parkingBrake && !surface.speedMps && !systems.controls.throttle,
  } as const;
}
export type RunupSeat = ReturnType<typeof runupCard>;

export function recordRunup(s: Runup, action: CheckAction): Runup {
  if (s.limit) return s;
  if (action.kind === "defer") return s.call === "pending"
    ? { ...s, sheet: changeChecklist(s.sheet, { kind: "resume" }), call: "deferred" } : s;
  if (action.kind !== "record" || action.tick !== s.current.tick || s.call === "pending"
    || !checks.includes(action.check)) return s;
  const check = action.check, state = checkStatus(s, check);
  if (state !== "Open" && state !== "Recheck") return s;
  if (check === "controls") return { ...s, verifiedControls: true };
  if (check === "power") {
    const p = observed(s.current);
    return { ...s, power: { tick: action.tick, rpm: p.rpm!, oilPsi: p.oilPsi!, returned: false, supported: fresh(s.current) } };
  }
  const index = row[check], at = changeChecklist(s.sheet, { kind: "go", index });
  const support = check === "configuration" ? { ...s.support, configuration: freshConfig(s.current) }
    : check === "idle" ? { ...s.support, idle: fresh(s.current) } : s.support;
  return { ...s, support, sheet: changeChecklist(at, { kind: "check", index, revision: at.revision }) };
}

// A recorded comparison is strictly limited to this exercise. Never return a
// departure, movement, aircraft-readiness or controller authorization flag.
export function reviewRunup(s: Runup, decision: Decision) {
  const p = s.current;
  const remaining = checks.filter(check => {
    if (!["Verified", "Recorded", "Self-reported"].includes(checkStatus(s, check))) return true;
    if (check === "configuration") return !s.support.configuration || !freshConfig(p);
    if (check === "power") return !s.power?.supported;
    if (check === "idle") return !s.support.idle || !fresh(p);
    return false;
  });
  const incomplete = s.limit !== null || remaining.length > 0 || s.firstMotion !== null || s.call === "pending"
    || !continuous(s.origin, p.surface) || !sameCenter(p) || !p.pilot || !neutral(p.axes) || !idle(p) || !configured(p)
    || p.systems.engine.kind !== "running";
  return {
    decision, remaining, incomplete,
    comparison: decision === "discontinue" ? "Exercise discontinued" : incomplete ? "Checks unresolved" : "Bench observations recorded",
  } as const;
}

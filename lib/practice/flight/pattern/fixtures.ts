import { clearances } from "../clearances";
import { changeCom, startCom } from "../com";
import { observeAir, type AirState } from "../dynamics";
import { field } from "../fixtures/localLesson";
import { startIndications } from "../indications";
import { runningSystems, stepSystems } from "../systems";
import { prepareWeather } from "../weather";
import { calm } from "../weather/fixtures";
import type { Conditions, Flight } from ".";

export type Scenario = "circuit" | "final" | "offset" | "amendment" | "continue" | "north";
export const scenarios: Record<Scenario, string> = {
  circuit: "A · Pattern entry",
  final: "B · Short final",
  offset: "C · Another final",
  amendment: "D · Changing picture",
  continue: "E · Tower update",
  north: "F · Another entry",
};

// Fixed 32 m/s equilibria with 20° flaps, computed once from the published
// lift, drag and pitch-rate equations. No guidance loop or target tracking.
export const level = { throttle: 0.8693975212191358, trim: 0.7110360363618827 };
export const descent = { throttle: 0.6110646809628411, trim: 0.27200571501711773 };
const pitch = (p: typeof level) => 3 + 6 * p.trim + 1.5 * (p.throttle - 0.5);

export function setup(air: AirState, settings: typeof level): Flight {
  const plan = prepareWeather(calm);
  if (!plan.ok) throw new Error(plan.path);
  const weather = plan.timeline[0];
  const controls = { drive: settings.throttle, trim: settings.trim, pitch: 0, roll: 0, rudder: 0, flapsDeg: 20 };
  const result = observeAir(air, controls, weather, "approach");
  if (result.kind !== "airborne") throw new Error(result.reason);
  let powered = runningSystems();
  // Pre-position the flap motor, then assign the entry stores at tick 0.
  for (let i = 0; i < 80; i++) powered = stepSystems(powered, { throttle: settings.throttle, flapsDeg: 20 }).state;
  const systems = { ...powered, fuelL: 72 };
  const motion = { kind: "air" as const, ...result.sample };
  const indications = startIndications({ tick: 0, systems, weather, motion }, changeCom(startCom(), { kind: "mic", com: 2 }));
  return { tick: 0, systems, weather, controls, indications, air: result.sample };
}

export function initial(scenario: Scenario): Flight {
  const common = { airspeedMps: 32, bankDeg: 0, yawOffsetDeg: 0 };
  if (scenario === "circuit" || scenario === "north") {
    const z = (field.pattern.altitudeFtMsl - field.elevationFtMsl) * 0.3048;
    return setup({
      ...common, positionM: [-1109, scenario === "north" ? 1750 : -1954, z],
      // The calibrated entrance bearing is constant across all decisions.
      // Exact westbound transfer is a limitation of the wheel model.
      courseTrueDeg: 46.159697259788004, pathDeg: 0, pitchDeg: pitch(level),
    }, level);
  }
  const slope = Math.PI / 60;
  // Twenty undisturbed seconds before the trainer's flare reference.
  const x = 711.498 + 20 * 32 * Math.cos(slope);
  const z = 2.462709 + 20 * 32 * Math.sin(slope);
  if (scenario === "offset") return setup({
    ...common, airspeedMps: 36, positionM: [x, 48, z], courseTrueDeg: 270, pathDeg: -5, pitchDeg: -0.55,
  }, { throttle: 0.34, trim: -0.55 });
  return setup({ ...common, positionM: [x, 0, z], courseTrueDeg: 270, pathDeg: -3, pitchDeg: pitch(descent) }, descent);
}

export const pending: Conditions = { authority: null, traffic: "unknown", withdrawn: false };
export const cleared: Conditions = {
  authority: { instruction: clearances.land, available: true }, traffic: "clear", withdrawn: false,
};
const occupied: Conditions = { authority: null, traffic: "occupied", withdrawn: true };
const continued: Conditions = { authority: null, traffic: "clear", withdrawn: false };

// These are supplied, completed observations at authored times. No choice,
// physical position or recognition answer can issue a landing instruction.
export function conditions(scenario: Scenario, tick: number): Conditions {
  switch (scenario) {
    case "circuit": return tick < 3768 ? pending : cleared;
    case "north": return pending;
    case "continue": return continued;
    case "amendment": return tick < 160 ? cleared : occupied;
    case "final": case "offset": return cleared;
    default: return pending;
  }
}

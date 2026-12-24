// Sector Trainer A rev 1, docs/product/flight/trainer.md. Synthetic bench model.
// The session owns elapsed time. An output is physical state, never a reading.
import * as z from "zod/mini";
import { trainer } from "../fixtures/localLesson";
import { freeze, type Immutable } from "../fixtures/localLesson/freeze";
import { stepMs } from "../session";

const ticksPerHour = 3_600_000 / stepMs;
const flapTravelDeg = 5 * stepMs / 1000;
const capacityAh = 8;

// Repeated subtraction in L or Ah can leave enough floating-point residue
// to start an engine with an exactly empty tank. Preserve whole intervals
// at a given hourly rate only when they reproduce the input exactly.
function ticksAvailable(amount: number, rate: number) {
  const units = amount * ticksPerHour;
  const wholeUnits = Math.round(units);
  const ticks = (wholeUnits / ticksPerHour === amount ? wholeUnits : units) / rate;
  const wholeTicks = Math.round(ticks);
  return wholeTicks * rate / ticksPerHour === amount ? wholeTicks : ticks;
}

const controlsSchema = z.strictObject({
  battery: z.boolean(), alternator: z.boolean(), avionics: z.boolean(),
  ignition: z.enum(["off", "run", "start"]),
  fuelValve: z.boolean(), mixture: z.enum(["cutoff", "run"]),
  throttle: z.number().check(z.gte(0), z.lte(1)),
  flapsDeg: z.literal([0, 10, 20]),
});
const storesSchema = z.strictObject({
  batteryAh: z.number().check(z.gte(0), z.lte(capacityAh)),
  fuelL: z.number().check(z.gte(0), z.lte(80)),
});
const faultsSchema = z.strictObject({ alternatorFailed: z.boolean() });

export type SystemsControls = Readonly<z.infer<typeof controlsSchema>>;
export type SystemsFaults = Readonly<z.infer<typeof faultsSchema>>;
type Stores = Readonly<z.infer<typeof storesSchema>>;
type FuelBlock = "valve-closed" | "mixture-cutoff" | "empty-tank";
type Engine = Immutable<
  | { kind: "stopped"; reason: FuelBlock | "ignition-off" | "no-power" | "released" | "timeout" | null }
  | { kind: "cranking"; ticks: number; fueledTicks: number; reason: FuelBlock | null }
  | { kind: "running" }
>;

export type TrainerSystems = Stores & Readonly<{
  controls: SystemsControls;
  faults: SystemsFaults;
  engine: Engine;
  engineRpm: number;
  oilPsi: number;
  flowLph: number;
  flapsDeg: number;
  mainPowered: boolean;
  avionicsPowered: boolean;
  busV: 0 | 24 | 28;
  alternatorWarning: boolean | null;
}>;

export type SystemsStep = Readonly<{
  state: TrainerSystems;
  /** Throttle available to motion for this interval, zero without sustained drive. */
  drive: number;
  /** Fractions of this step. Null means no new exhaustion of that supply. */
  poweredFraction: number;
  batteryDepletedAt: number | null;
  fuelDepletedAt: number | null;
}>;

function fuelBlock(c: SystemsControls, fuelL: number): FuelBlock | null {
  if (!c.fuelValve) return "valve-closed";
  if (c.mixture === "cutoff") return "mixture-cutoff";
  return fuelL > 0 ? null : "empty-tank";
}

const generating = (c: SystemsControls, faults: SystemsFaults) =>
  c.battery && c.alternator && !faults.alternatorFailed;
const flowLph = (c: SystemsControls, running: boolean, fueledCrank: boolean) =>
  running ? 6 + 24 * c.throttle : fueledCrank ? 6 : 0;

function snapshot(
  controls: SystemsControls, faults: SystemsFaults, engine: Engine, stores: Stores, flapsDeg: number,
): TrainerSystems {
  const running = engine.kind === "running";
  const alternator = running && generating(controls, faults);
  const mainPowered = alternator || (controls.battery && stores.batteryAh > 0);
  const cranking = engine.kind === "cranking";
  return freeze({
    controls: { ...controls }, faults: { ...faults }, engine: { ...engine }, ...stores, flapsDeg,
    engineRpm: running ? 750 + 1800 * controls.throttle : cranking ? 240 : 0,
    oilPsi: running ? 50 + 10 * controls.throttle : 0,
    flowLph: flowLph(controls, running, cranking && !engine.reason),
    mainPowered, avionicsPowered: mainPowered && controls.avionics,
    busV: alternator ? 28 : mainPowered ? 24 : 0,
    alternatorWarning: mainPowered ? !alternator : null,
  });
}

// Store overrides are for independent depletion benches only.
export function coldSystems(stores: Partial<Stores> = {}): TrainerSystems {
  const initial = storesSchema.parse({ batteryAh: capacityAh, fuelL: 80, ...stores });
  return snapshot({
    battery: false, alternator: false, avionics: false, ignition: "off",
    fuelValve: false, mixture: "cutoff", throttle: 0, flapsDeg: 0,
  }, { alternatorFailed: false }, { kind: "stopped", reason: null }, initial, 0);
}

export function runningSystems(stores: Partial<Stores> = {}): TrainerSystems {
  const { batteryAh, fuelL } = trainer.ready;
  const initial = storesSchema.parse({ batteryAh, fuelL, ...stores });
  if (initial.fuelL === 0) throw new RangeError("A running fixture requires fuel");
  return snapshot({
    battery: true, alternator: true, avionics: true, ignition: "run",
    fuelValve: true, mixture: "run", throttle: 0, flapsDeg: 0,
  }, { alternatorFailed: false }, { kind: "running" }, initial, 0);
}

/** End a hold on pause or lost capture. No interval, fuel burn or charge transfer. */
export function releaseStarter(s: TrainerSystems): TrainerSystems {
  if (s.controls.ignition !== "start") return s;
  const engine = s.engine.kind === "cranking" ? { kind: "stopped", reason: "released" } as const : s.engine;
  return snapshot({ ...s.controls, ignition: "run" }, s.faults, engine,
    { fuelL: s.fuelL, batteryAh: s.batteryAh }, s.flapsDeg);
}

function electrical(
  s: TrainerSystems, c: SystemsControls, cranking: boolean, generatingFraction: number,
) {
  if (!c.battery) {
    return { poweredFraction: 0, batteryDepletedAt: null, batteryAh: s.batteryAh, flapsDeg: s.flapsDeg };
  }
  // A driven alternator may quit partway through the tick as fuel runs out.
  // The battery then carries the remaining loads, including any moving flap.
  const travel = Math.min(1, Math.abs(c.flapsDeg - s.flapsDeg) / flapTravelDeg);
  const baseA = 4 + (c.avionics ? 6 : 0) + (cranking ? 90 : 0);
  let poweredFraction = generatingFraction;
  let available = Math.min(capacityAh * ticksPerHour, ticksAvailable(s.batteryAh, 1) + 2 * generatingFraction);
  let batteryDepletedAt: number | null = null;
  for (const [end, amps] of [[travel, baseA + 4], [1, baseA]]) {
    if (available === 0 || end <= poweredFraction) continue;
    const load = amps * (end - poweredFraction);
    if (available <= load) {
      poweredFraction = available === load ? end : poweredFraction + available / amps;
      batteryDepletedAt = poweredFraction;
      available = 0;
    } else {
      poweredFraction = end;
      available -= load;
    }
  }
  const delta = c.flapsDeg - s.flapsDeg;
  const flapsDeg = s.flapsDeg + Math.sign(delta) * Math.min(Math.abs(delta), flapTravelDeg * poweredFraction);
  return { poweredFraction, batteryDepletedAt, batteryAh: available / ticksPerHour, flapsDeg };
}

function nextEngine(
  before: Engine, c: SystemsControls, startRequested: boolean, power: ReturnType<typeof electrical>,
  blocked: FuelBlock | null,
): Engine {
  if (before.kind === "running") {
    const reason = c.ignition === "off" ? "ignition-off" : blocked;
    return reason ? { kind: "stopped", reason } : before;
  }
  if (!startRequested) {
    return before.kind === "cranking" ? { kind: "stopped", reason: "released" } : before;
  }
  if (power.poweredFraction < 1) return { kind: "stopped", reason: "no-power" };
  const ticks = before.kind === "cranking" ? before.ticks + 1 : 1;
  const fueledTicks = blocked ? 0 : before.kind === "cranking" ? before.fueledTicks + 1 : 1;
  if (fueledTicks >= 20) return { kind: "running" };
  if (power.batteryAh === 0) return { kind: "stopped", reason: "no-power" };
  if (ticks >= 60) return { kind: "stopped", reason: "timeout" };
  return { kind: "cranking", ticks, fueledTicks, reason: blocked };
}

/** Sample latched settings and a held key once, integrate 50 ms, then publish. */
export function stepSystems(
  s: TrainerSystems, changes: Partial<SystemsControls> = {}, faults: SystemsFaults = s.faults,
): SystemsStep {
  const c = controlsSchema.parse({ ...s.controls, ...changes });
  const checkedFaults = faultsSchema.parse(faults);
  const fueled = !fuelBlock(c, s.fuelL);
  const running = s.engine.kind === "running" && c.ignition !== "off" && fueled;
  // An unsuccessful press cannot become a fresh START when conditions improve.
  const startRequested = c.ignition === "start" && s.engine.kind !== "running"
    && (s.controls.ignition !== "start" || s.engine.kind === "cranking");
  const cranking = startRequested && c.battery && s.batteryAh > 0;
  const burn = flowLph(c, running, cranking && fueled);
  const available = burn > 0 ? ticksAvailable(s.fuelL, burn) : 0;
  const generatingFraction = running && generating(c, checkedFaults) ? Math.min(1, available) : 0;
  const power = electrical(s, c, cranking, generatingFraction);

  const demand = burn === 0 ? 0 : cranking ? power.poweredFraction : 1;
  const fuelDepletedAt = demand > 0 && available <= demand ? available : null;
  const fuelL = demand === 0 ? s.fuelL : Math.max(0, available - demand) * burn / ticksPerHour;
  const engine = nextEngine(s.engine, c, startRequested, power, fuelBlock(c, fuelL));
  return Object.freeze({
    state: snapshot(c, checkedFaults, engine, { batteryAh: power.batteryAh, fuelL }, power.flapsDeg),
    drive: running && available >= 1 ? c.throttle : 0,
    poweredFraction: power.poweredFraction, batteryDepletedAt: power.batteryDepletedAt, fuelDepletedAt,
  });
}

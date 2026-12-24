// Trainer A revision 1, docs/product/flight/trainer.md. Values here are
// for the model and review. The seat receives only the indicated projection.
import type { AirSample } from "../dynamics";
import { field } from "../fixtures/localLesson";
import { stepMs } from "../session";
import type { SurfaceState, SurfaceSweep } from "../surface";
import type { TrainerSystems } from "../systems";
import { indicatedAltitudeFt, windLimit, type Weather } from "../weather";

type Air = { kind: "air" } & Pick<AirSample,
  "positionM" | "headingTrueDeg" | "headingRateDegPerSec" | "pitchDeg" | "bankDeg" | "yawOffsetDeg" | "airspeedMps" | "groundMps">;
type Surface = { kind: "surface" } & Omit<SurfaceState, "parkingBrake"> & Pick<SurfaceSweep, "curvatureRadPerM">;

export type GaugeFrame = Readonly<{
  tick: number;
  motion: Readonly<Air | Surface>;
  systems: TrainerSystems;
  weather: Weather | null;
}>;

export const calibration = {
  // Gauge, time constant in seconds, main bus, review units.
  airspeedKt: ["airspeed", 0.5, false, "kt"],
  altitudeFtMsl: ["altitude", 0.3, false, "ft MSL"],
  verticalFpm: ["vertical", 3, false, "ft/min"],
  compassMagDeg: ["compass", 0.5, false, "°M"],
  rpm: ["rpm", 0.4, false, "rpm"],
  oilPsi: ["oil", 2, false, "psi"],
  pitchDeg: ["attitude", 0.2, true, "°"],
  bankDeg: ["attitude", 0.2, true, "°"],
  headingMagDeg: ["heading", 0.2, true, "°M"],
  turnRateDegPerSec: ["turn", 0.2, true, "°/s"],
  ball: ["turn", 0.4, true, "deflection"],
  fuelL: ["fuel", 0.5, true, "L"],
  flapsDeg: ["flaps", 0.5, true, "°"],
} as const;
type Channel = keyof typeof calibration;
export type FrozenGauge = typeof calibration[Channel][0];
export type Measurement = Readonly<{
  tick: number | null; target: number | null; value: number | null; frozen: boolean;
  /** Review-only response to the same input history with normal lag and no freeze. */
  working: number | null;
}>;
export type Gauges = Readonly<Record<Channel, Measurement>>;
export const channels = Object.keys(calibration) as Channel[];
export const startupTicks = 1000 / stepMs;
const wrap = (deg: number) => (deg < 0 ? deg + 360 : deg) % 360;
const radians = Math.PI / 180;

function forwardAirspeed(surface: Surface, weather: Weather | null) {
  if (!weather || windLimit(weather) || weather.motion.kind !== "steady") return null;
  const [east, north] = weather.motion.vector;
  const a = surface.headingTrueDeg;
  const along = (a % 180 === 0 ? 0 : east * Math.sin(a * radians))
    + (a % 180 === 90 ? 0 : north * Math.cos(a * radians));
  return (surface.speedMps - along) * 3600 / 1852;
}

function targets({ motion: m, weather, systems: s }: GaugeFrame): Record<Channel, number | null> {
  const air = m.kind === "air";
  const magnetic = wrap(m.headingTrueDeg - field.variationEastDeg);
  const z = air ? m.positionM[2] : 0;
  return {
    airspeedKt: air ? m.airspeedMps * 3600 / 1852 : forwardAirspeed(m, weather),
    altitudeFtMsl: weather ? indicatedAltitudeFt(weather, z, 29.92) : null,
    verticalFpm: air ? m.groundMps[2] * 60 / 0.3048 : 0,
    pitchDeg: m.pitchDeg, bankDeg: air ? m.bankDeg : 0,
    headingMagDeg: magnetic, compassMagDeg: magnetic,
    turnRateDegPerSec: air ? m.headingRateDegPerSec : m.curvatureRadPerM * m.speedMps / radians,
    ball: air && m.yawOffsetDeg !== 0 ? -m.yawOffsetDeg / 3 : 0,
    rpm: s.engineRpm, oilPsi: s.oilPsi, fuelL: s.fuelL, flapsDeg: s.flapsDeg,
  };
}

function follow(angle: boolean, previous: number, target: number, gain: number) {
  const delta = target - previous;
  const shortest = angle && Math.abs(delta) > 180 ? delta - 360 * Math.sign(delta) : delta;
  const value = previous + shortest * gain;
  return angle ? wrap(value) : value;
}

function sample(
  key: Channel, tick: number, target: number | null, ready: boolean,
  frozen: readonly FrozenGauge[], old?: Measurement,
): Measurement {
  const [gauge, tau, powered] = calibration[key];
  if (target !== null && !Number.isFinite(target)) throw new RangeError("Invalid instrument target");
  if ((powered && !ready) || target === null) return { tick: null, target, value: null, working: null, frozen: false };
  // A cold instrument cannot contribute a sample from an earlier power cycle.
  if (old?.value == null) return { tick, target, value: target, working: target, frozen: false };
  const angle = key === "headingMagDeg" || key === "compassMagDeg";
  const gain = 1 - Math.exp(-stepMs / 1000 / tau);
  const working = follow(angle, old.working ?? old.value, target, gain);
  if (frozen.includes(gauge)) return { tick: old.tick, target, value: old.value, working, frozen: true };
  const value = old.working === old.value ? working : follow(angle, old.value, target, gain);
  return { tick, target, value, working, frozen: false };
}

export function readGauges(frame: GaugeFrame, ready: boolean, frozen: readonly FrozenGauge[], old?: Gauges): Gauges {
  const t = targets(frame);
  const readings = {} as Record<Channel, Measurement>;
  for (const key of channels) readings[key] = sample(key, frame.tick, t[key], ready, frozen, old?.[key]);
  return readings;
}

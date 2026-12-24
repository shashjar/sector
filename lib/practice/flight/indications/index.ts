import { startCom, type ComState } from "../com";
import type { Point } from "../fixtures/localLesson";
import { onAirspeedScale, type PanelReading } from "../interior/panel";
import { readGauges, startupTicks, type FrozenGauge, type GaugeFrame, type Gauges } from "./gauges";
import { deviation, type NavSignal } from "./guidance";
import {
  changeStack, powerStack, selection, stackPositions, startStack, type InstrumentCommand, type Stack,
} from "./stack";

export { calibration, channels, type FrozenGauge } from "./gauges";
export { type NavSignal } from "./guidance";
export { parseNav, stackControls, type InstrumentCommand, type KeyId, type DialId } from "./stack";

export type InstrumentFrame = GaugeFrame & Readonly<{ navSignal?: NavSignal | null }>;
export type Indications = Readonly<{
  tick: number;
  mainTicks: number;
  avionicsTicks: number;
  volts: number | null;
  warning: boolean;
  gauges: Gauges;
  stack: Stack;
  positionM: Point;
  signal: NavSignal | null;
}>;
const powered = (on: boolean, previous: number) => on ? Math.min(startupTicks, previous + 1) : 0;
const status = (ticks: number) => ticks === 0 ? "off" : ticks < startupTicks ? "starting" : "ready";
const darkRoute: readonly string[] = Object.freeze([]);

function observe(frame: InstrumentFrame, stack: Stack, frozen: readonly FrozenGauge[], previous?: Indications): Indications {
  const { tick, systems, motion } = frame;
  const positionM: Point = motion.kind === "air" ? [motion.positionM[0], motion.positionM[1]] : [motion.eastM, motion.northM];
  if (!Number.isSafeInteger(tick) || tick < 0 || (previous && previous.tick + 1 !== tick)
    || (motion.kind !== "air" && motion.kind !== "surface")
    || !positionM.every(Number.isFinite) || motion.headingTrueDeg < 0 || motion.headingTrueDeg >= 360
    || (motion.kind === "air" && (!Number.isFinite(motion.positionM[2]) || motion.positionM[2] < 0))
    || (motion.kind === "air" ? motion.airspeedMps < 0 : motion.speedMps < 0)
    || ![0, 24, 28].includes(systems.busV) || typeof systems.avionicsPowered !== "boolean"
    || systems.mainPowered !== (systems.busV === 24 || systems.busV === 28)
    || (systems.avionicsPowered && !systems.mainPowered)) throw new RangeError("Invalid instrument frame");
  const mainTicks = powered(systems.mainPowered, previous?.mainTicks ?? startupTicks);
  const avionicsTicks = powered(systems.avionicsPowered, previous?.avionicsTicks ?? startupTicks);
  return {
    tick, mainTicks, avionicsTicks, positionM, signal: frame.navSignal ? { ...frame.navSignal } : null,
    volts: systems.busV || null, warning: systems.mainPowered && systems.alternatorWarning === true,
    stack: powerStack(stack, avionicsTicks === startupTicks),
    gauges: readGauges(frame, mainTicks === startupTicks, frozen, previous?.gauges),
  };
}

export function startIndications(frame: InstrumentFrame, com?: ComState) {
  if (com && com.powered !== frame.systems.avionicsPowered) throw new RangeError("Inconsistent initial COM power");
  return observe(frame, startStack(com ?? startCom()), []);
}

/** Host-only step. Sample the new physical state once each committed tick.
 * Scripted freezes never enter the pilot command or display projection. */
export function stepIndications(s: Indications, frame: InstrumentFrame, frozen: readonly FrozenGauge[] = []) {
  return observe(frame, s.stack, frozen, s);
}

export function changeInstruments(s: Indications, command: InstrumentCommand): Indications {
  const stack = changeStack(s.stack, command);
  return stack === s.stack ? s : { ...s, stack };
}

type Readings = Omit<PanelReading, "altitudeFtMsl"> & Readonly<{ altitudeFtMsl: number | null }>;
export type InstrumentSeat = Readonly<{
  readings: Readings;
  pitotAvailable: boolean;
  main: ReturnType<typeof status>;
  avionics: ReturnType<typeof status>;
  selector: ReturnType<typeof selection> | null;
  positions: ReturnType<typeof stackPositions>;
}>;

function required(value: number | null) {
  if (value === null) throw new Error("Missing independent indication");
  return value;
}

export function instrumentSeat(s: Indications): InstrumentSeat {
  const { stack, gauges: g } = s;
  const { com, nav, xpdr, source, leg, gps } = stack;
  return {
    main: status(s.mainTicks), avionics: status(s.avionicsTicks), positions: stackPositions(stack),
    pitotAvailable: g.airspeedKt.value !== null, selector: com.powered ? selection(stack) : null,
    readings: {
      airspeedKt: onAirspeedScale(g.airspeedKt.value) ? g.airspeedKt.value : null,
      altitudeFtMsl: g.altitudeFtMsl.value, verticalFpm: required(g.verticalFpm.value),
      pitchDeg: g.pitchDeg.value, bankDeg: g.bankDeg.value, headingMagDeg: g.headingMagDeg.value,
      compassMagDeg: required(g.compassMagDeg.value), turnRateDegPerSec: g.turnRateDegPerSec.value,
      ball: g.ball.value, rpm: required(g.rpm.value), oilPsi: required(g.oilPsi.value),
      fuelL: g.fuelL.value, flapsDeg: g.flapsDeg.value, volts: s.volts, alternatorWarning: s.warning,
      com, nav, xpdr, source, deviation: deviation(stack, s.positionM, s.signal),
      draft: com.powered ? gps.draft : darkRoute, loaded: com.powered ? gps.loaded : darkRoute, leg: com.powered ? leg : null,
    },
  };
}

// The 3D altimeter has a fixed 29.92 window and no unavailable flag.
// Withhold the incompatible panel. The other textual readings stay usable.
export function instrumentLimit(seat: InstrumentSeat) {
  return seat.readings.altitudeFtMsl === null ? "Matched pressure unavailable" : null;
}

export function panelReading({ readings }: InstrumentSeat): PanelReading | null {
  return readings.altitudeFtMsl === null ? null : { ...readings, altitudeFtMsl: readings.altitudeFtMsl };
}

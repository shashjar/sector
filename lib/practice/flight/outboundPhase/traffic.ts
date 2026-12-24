// A separate, supplied traffic encounter. N743KT remains at its documented
// position on the run-up pad. N347KT starts lined up, waiting. Neither track
// can grant the student entry. No arrival calls or clocks are reused.
import { observeAir, stepAir, type AirSample } from "../dynamics";
import { field, traffic, trainer } from "../fixtures/localLesson";
import { stepMs } from "../session";
import { contact, type Targets } from "../trafficView";
import type { Weather } from "../weather";

export const calls = [
  { after: 600, speaker: "Tower", text: "Skyhawk 347KT, Runway 27, cleared for takeoff." },
  { after: 676, speaker: "Traffic", text: "Runway 27, cleared for takeoff, Skyhawk 347KT." },
] as const;
const rollout = 760; // 38 s. Readback ended at 37.2 s.
const release = rollout + 378;
const acceleration = trainer.surface.fullDriveMps2 - trainer.surface.coastMps2;
const [lineup] = field.points.line27;
const strip = field.strips.p27;
const ready = traffic[0];
export type Neighbor = Readonly<{
  air: AirSample | null;
  targets: Targets;
  protected27: boolean;
  protected18: boolean;
  departurePath: boolean;
}>;

export function otherAircraft(tick: number, origin: number, weather: Weather, previous?: Neighbor): Neighbor {
  const age = tick - origin;
  const elapsed = Math.max(0, Math.min(age, release) - rollout) * stepMs / 1000;
  const east = lineup - acceleration * elapsed ** 2 / 2;
  let air: AirSample | null = null;
  if (age >= release) {
    // Same calm 1.8 m/s² roll and release as Trainer A. A supplied pilot
    // input trace keeps the traffic moving after it leaves the runway.
    const flying = age - release;
    const controls = {
      pitch: flying <= 300 ? 1 : 0, rudder: 0, roll: 0, drive: flying <= 4000 ? 1 : .5,
      trim: flying > 300 && flying <= 4000 ? .875 : 0, flapsDeg: 0,
    };
    const step = flying ? stepAir(previous!.air!, controls, weather, "departure") : observeAir({
      positionM: [east, 0, 0], courseTrueDeg: 270, pitchDeg: 9, airspeedMps: acceleration * elapsed,
      bankDeg: 0, yawOffsetDeg: 0, pathDeg: 0,
    }, controls, weather, "departure");
    if (step.kind !== "airborne") throw new Error("Unsupported outbound traffic");
    air = step.sample;
  }
  const departing = { positionM: air?.positionM ?? [east, 0, 0] as const, headingTrueDeg: 270 };
  const parked = { positionM: ready.positionM, headingTrueDeg: ready.headingTrueDeg };
  const shapes = [parked, departing] as const;
  return {
    air, targets: { tick, shapes },
    protected27: shapes.some(s => contact(s, "27") !== "outside"),
    protected18: shapes.some(s => contact(s, "18") !== "outside"),
    // Also withhold release until the departing aircraft's tail is past
    // the west end. A scenario wait, never a general separation rule.
    departurePath: departing.positionM[0] + trainer.tailM >= strip.ends[0].threshold[0],
  };
}

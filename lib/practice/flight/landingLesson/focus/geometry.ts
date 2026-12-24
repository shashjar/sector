import { field, trainer } from "../../fixtures/localLesson";
import type { Mode } from "../../inboundPhase/guide";
import { onAirspeedScale } from "../../interior/panel";
import type { Flight } from "../../pattern";
import { track } from "../../pattern/geometry";
import { attitude, cabinPoint, fromBody, worldPoint, type Pose } from "../../projection";
import { sightLimit, type Weather } from "../../weather";

export type Aim = "blocks" | "numbers";

// Both 27 strips use outside/ground.runway in field-local coordinates.
// These are the gaps between the two painted shapes, not touchdown targets.
const threshold = field.strips.p27.ends[1].threshold[0];
const along = { blocks: (305 + 348) / 2, numbers: (63 + 79) / 2 };
export const distances = [1, 0.5, 0.2] as const;
type Station = typeof distances[number];

export function station(eastM: number) {
  // Use the first measured sample within five metres after the gate. A
  // late turn or skipped sample cannot be filled from a later position.
  return distances.find(nm => {
    const past = threshold + nm * 1852 - eastM;
    return past >= 0 && past <= 5;
  });
}

// Angle up in the aircraft's fixed forward image, including bank and eye
// offset. Exclude the edge of the windshield and the deck's opaque lip
// and cowl (flight-deck.md, rev 1). No pixel, gaze or visibility evidence.
export function reference(aim: Aim, pose: Pose, weather: Weather) {
  const point = worldPoint([threshold - along[aim], 0, 0]);
  const local = point.sub(worldPoint(pose.positionM)).applyQuaternion(attitude(pose).invert());
  const { x, y, z } = local.sub(cabinPoint(trainer.eye));
  const depth = -z;
  const up = y / depth;
  const [, , height] = trainer.eye;
  if (!(depth > 2 && Math.abs(x) < 0.3 * depth && up < 0.25
    && height + trainer.glareShield[0] * up > trainer.glareShield[2]
    && height + trainer.cowling[0] * up > trainer.cowling[2])) return null;
  const eye = fromBody(pose, trainer.eye);
  if (sightLimit(weather, local.length(), eye[2], 0) !== "possible") return null;
  return Math.atan(up) * 180 / Math.PI;
}

export function sample(at: Station, aim: Aim, flight: Flight, guide: Mode, leveling: boolean) {
  const { air, indications, systems, tick } = flight;
  function needle(key: "airspeedKt" | "pitchDeg" | "flapsDeg") {
    const gauge = indications.gauges[key];
    if (indications.tick !== tick || gauge.tick !== tick || gauge.frozen) return null;
    return gauge.value;
  }
  const speed = needle("airspeedKt");
  return {
    at, tick, angleDeg: reference(aim, air, flight.weather), guide, leveling,
    pitchDeg: air.pitchDeg, indicatedPitchDeg: needle("pitchDeg"), bankDeg: air.bankDeg,
    headingTrueDeg: air.headingTrueDeg, trackTrueDeg: track(air),
    airspeedKt: air.airspeedMps * 3600 / 1852, indicatedKt: onAirspeedScale(speed) ? speed : null,
    flapSelectionDeg: systems.controls.flapsDeg, flapsDeg: systems.flapsDeg, flapReadingDeg: needle("flapsDeg"),
    throttle: systems.controls.throttle,
  } as const;
}
export type Sample = ReturnType<typeof sample>;

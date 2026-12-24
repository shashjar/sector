import { straightInCallsign, type Arrival } from "../arrivalRadio";
import { targets as cruiseTargets } from "../arrivalPrep/station";
import type { AirSample } from "../dynamics";
import { straightIn } from "../neighbors";
import { otherAircraft, type Neighbor } from "../outboundPhase/traffic";
import { stepMs } from "../session";
import { contact, type Scan, type Targets } from "../trafficView";
import type { Weather } from "../weather";
import { quarryRange } from "./guide";
import type { ArrivalTrial } from "./types";

// The supplied cruise has eastbound traffic, not the preceding
// takeoff at Bravo. Preserve its original trajectory through parking.
export function crossing(tick: number, beganAt: number) {
  const targets = { ...cruiseTargets(tick - beganAt), tick };
  return { targets, crossing: true, protected27: targets.shapes.some(s => contact(s, "27") !== "outside") } as const;
}

type Earlier = Neighbor | ReturnType<typeof crossing>;

export type Traffic = Readonly<{
  beganAt: number; // Original departure epoch.
  origin: number; // The zero of the independent straight-in trace.
  exit: "D" | "E";
  previous: Earlier;
  leader: ReturnType<typeof straightIn>;
  status: Arrival["traffic"];
  targets: Targets;
}>;

function sample(beganAt: number, origin: number, exit: Traffic["exit"], previous: Earlier): Traffic {
  const { tick, shapes: [parked, departing] } = previous.targets;
  const leader = straightIn(tick, origin, exit);
  const { positionM, headingTrueDeg } = leader;
  const status = previous.protected27 || leader.occupies.includes("27") ? "occupied"
    : leader.leg === "final" ? "final" : leader.leg === "clear" ? "clear" : "unknown";
  const targets: Targets = { tick, shapes: [parked, departing, { positionM, headingTrueDeg }] };
  return { beganAt, origin, exit, previous, leader, status, targets };
}

// Set the encounter once, at opt-in, while the new airplane is far to
// the east. Its remaining time to touchdown never chases the learner.
export function encounter(previous: Earlier, beganAt: number, air: AirSample, trial: ArrivalTrial) {
  const late = trial === "occupied";
  const leadIn = quarryRange(air) / 44 + (late ? 110 : 40);
  const origin = previous.targets.tick + Math.round(leadIn * 1000 / stepMs);
  return sample(beganAt, origin, late ? "E" : "D", previous);
}

export function moveTraffic(t: Traffic, tick: number, weather: Weather) {
  const previous = "crossing" in t.previous ? crossing(tick, t.beganAt)
    : otherAircraft(tick, t.beganAt, weather, t.previous);
  return sample(t.beganAt, t.origin, t.exit, previous);
}

// This never supplies a sighting report. A competing cue, lost frame,
// stale branch, partial silhouette or missing view withholds support.
export function visible(targets: Targets, scan: Scan | null) {
  const pair = scan?.pair;
  if (scan?.targets !== targets || targets.shapes.length !== 3 || pair?.length !== 3) return false;
  return pair[0]?.cue === null && pair[1]?.cue === null && !!pair[2]?.cue && pair[2].limit === "shape";
}

export function trafficCall({ leader }: Traffic) {
  return leader.message ? "Skyhawk " + straightInCallsign.slice(1) + ", " + leader.message + "." : null;
}

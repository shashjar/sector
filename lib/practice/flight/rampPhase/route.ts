import { readClearance, type ClearanceLedger } from "../clearances";
import { field, instructions } from "../fixtures/localLesson";
import { assessTaxi, type Movement, type Track } from "../ground-route";
import { contact, onTaxiway } from "../ground-route/measure";
import { stepSurface, sweptBounds, type SurfaceSweep } from "../surface";
import type { RampSeat, Trial } from "./types";

type Assessment = ReturnType<typeof assessTaxi>;
const { points, holds } = field;
const alphaChange = instructions.find(i => i.revision === "G2")!.trigger!.xM;
const forkChange = instructions.find(i => i.revision === "charlieStop")!.trigger!.xM;

// Distinguish the measured stop from a grant. Neither the named seat
// coordinate nor the handle alone proves a stationary, clear footprint.
export function stoppedAt({ aircraft, leg, passage }: Track): RampSeat["hold"] {
  if (aircraft.speedMps || aircraft.pitchDeg) return null;
  const stationary = stepSurface(aircraft, { drive: 0, brake: 0, rudder: 0 });
  if (!stationary.ok) return null;
  const box = sweptBounds(stationary.sweep);
  if (leg === "park" || leg === "west") {
    return !passage && aircraft.eastM >= points.west[0] && onTaxiway(box, "A")
      && box[2] < holds.a18w.line[0] && contact(box, "18") === "clear" ? "west" : null;
  }
  if (leg !== "b" && leg !== "c") return null;
  return aircraft.northM >= points[leg][1] && onTaxiway(box, leg === "b" ? "B" : "C")
    && box[3] < holds[leg === "b" ? "b27" : "c27"].line[1] && contact(box, "27") === "clear" ? leg : null;
}

export function trigger(trial: Trial, before: Track, after: Track) {
  const x = before.aircraft.eastM, next = after.aircraft.eastM;
  if (trial === "holdBefore18" && x < alphaChange && next >= alphaChange) return "G2";
  if (trial === "charlieStop" && x < forkChange && next >= forkChange) return "charlieStop";
  return null;
}

export function acknowledged(ledger: ClearanceLedger, revision: string) {
  const row = readClearance(ledger);
  return row.status === "received" && row.acknowledged && row.instruction.revision === revision;
}

// SEC-056 normally suspends a failed cursor advance. Allow only the common
// Alpha segment before 18 to remain unspent while an amendment interrupts
// the approach to West. A standing recheck will consume it after readback.
function unresolvedWest(result: Assessment) {
  const { ledger, track, events } = result;
  const event = events[0], sample = event?.sample;
  const row = ledger.find(r => !r.retiredBy && r.instruction.scope === "movement");
  return track.leg === "park" && !track.passage && events.length === 1 && event.kind === "uncertain"
    && event.revision === "G2" && event.place === "west"
    && sample && sample.to === track.aircraft && onTaxiway(sample.extent, "A")
    && contact(sample.extent, "18") === "clear" && sample.extent[2] < holds.a18w.line[0]
    && row?.instruction.revision === "G2" && !row.acknowledged && row.next === 0
    && ledger.some(r => r.instruction.revision === "G1" && r.instruction.aircraft === row.instruction.aircraft
      && r.acknowledged && r.retiredBy === "G2");
}

export function measureTaxi(before: Track, ledger: ClearanceLedger, tick: number, sweeps: readonly SurfaceSweep[]): Assessment {
  const result = assessTaxi(before, ledger, tick, sweeps);
  if (result.suspend && sweeps.length === 1 && unresolvedWest(result)) {
    const events: Movement[] = [];
    if (before.aircraft.speedMps > 0 && result.track.aircraft.speedMps === 0) {
      events.push({ ...result.events[0], kind: "stopped" });
    }
    return { ...result, events, suspend: false };
  }
  return result;
}

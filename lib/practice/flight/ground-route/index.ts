// One evaluation AFTER due withdrawals, receiver events and movement.
// The caller supplies the current ledger and one committed physical tick.
// No pilot input, diagram or nearest waypoint can stand in for a sweep.
import { checkAction, consume, G1, type ClearanceLedger } from "../clearances";
import { field } from "../fixtures/localLesson";
import { startSurface, type SurfaceState, type SurfaceSweep } from "../surface";
import { boundary, contact, measureTick, onTaxiway, type Boundary, type Measurement } from "./measure";

type Leg = "park" | "west" | "clear" | "east" | "a2" | "c1" | "corner" | "b1" | "b" | "c";
type Passage = Readonly<{ revision: string; cleared: boolean }>;
export type Track = Readonly<{
  tick: number;
  aircraft: SurfaceState;
  leg: Leg;
  passage: Passage | null;
}>;
export function startTrack(): Track {
  return { tick: 0, aircraft: startSurface(), leg: "park", passage: null };
}

export type Movement = Readonly<{
  tick: number;
  revision: string | null;
  received: boolean;
  kind: "reached" | "crossing" | "tail-clear" | "hold" | "stopped" | "deviation" | "contact" | "incursion" | "uncertain";
  place: Leg | Boundary;
  sample: Measurement | null;
}>;

type Evaluation = Readonly<{
  track: Track;
  ledger: ClearanceLedger;
  events: readonly Movement[];
  suspend: boolean;
}>;

const { points, taxiwayWidthM } = field;
const cross18 = G1.actions[1];
const active = (ledger: ClearanceLedger) => ledger.find(row =>
  row.instruction.scope === "movement" && !row.retiredBy && row.instruction.aircraft === G1.aircraft);

function measurePiece(track: Track, ledger: ClearanceLedger, tick: number, sample: Measurement, suspended: boolean): Evaluation {
  let { leg, passage } = track;
  const { extent, to } = sample;
  const row = active(ledger);
  const revision = row?.instruction.revision ?? null;
  const unsupported = row && (row.instruction.station !== G1.station || row.instruction.channelKHz !== G1.channelKHz);
  const events: Movement[] = [];
  let suspend = suspended;
  function record(kind: Movement["kind"], place: Movement["place"]) {
    events.push({ tick, revision, received: row?.delivery === "received", kind, place, sample });
    if (kind === "uncertain" || kind === "incursion" || kind === "contact" || kind === "deviation") suspend = true;
  }
  function result(): Evaluation {
    return { track: { tick, aircraft: to, leg, passage }, ledger, events, suspend };
  }

  // Test both strips even if the other one already requires suspension.
  for (const runway of ["18", "27"] as const) {
    const exposure = contact(extent, runway);
    if (exposure === "clear") continue;
    const line = boundary(sample, runway);
    const initial = contact(sample.before, runway);
    const ongoing = runway === "18" && passage && !passage.cleared;
    // The only crossing in this outbound exercise is eastbound on Alpha.
    // A delivered taxi or Tower instruction never substitutes for it.
    const alpha = runway === "18" && onTaxiway(extent, "A") && to.eastM >= sample.from.eastM;
    const status = alpha && row && leg === "west" && !passage?.cleared
      ? checkAction(ledger, row.instruction, cross18) : "not-issued";
    // A straight authorised sweep can land within roundoff of the line
    // after the previous taxi. Treat the entire uncertain band as occupied.
    // Entry still needs a known-clear start, and only a later definitely
    // clear sample can establish tail clearance. Never change the pose.
    if (unsupported || exposure === "unknown" || initial === "unknown") {
      const protectedSweep = !unsupported && status === "available" && (ongoing || initial === "clear")
        && sample.sweep.curvatureRadPerM === 0 && Math.abs(to.headingTrueDeg - 90) <= 1e-9
        && to.eastM > sample.from.eastM && extent.every(Number.isFinite);
      if (!protectedSweep) {
        record("uncertain", line);
        continue;
      }
    }
    if (ongoing && (revision !== passage?.revision || status !== "available")) {
      record("uncertain", line); // Never rewrite an earlier authorized entry.
    } else if (status !== "available" || !revision) {
      const open = row?.instruction.actions.some(term => term.kind === "cross" && term.runway === runway);
      const unsure = open && (status === "clarify" || status === "readback");
      record(unsure ? "uncertain" : exposure === "touch" ? "contact" : "incursion", line);
    } else if (!passage) {
      if (initial !== "clear" || line !== "a18w" || contact(sample.after, "18") === "clear") {
        record("uncertain", line);
      } else {
        passage = { revision, cleared: false };
        record("crossing", line);
      }
    } else if (contact(sample.after, "18") === "clear") {
      if (sample.after[0] <= field.holds.a18e.line[0]) record("uncertain", line);
      else {
        passage = { ...passage, cleared: true };
        record("tail-clear", "a18e");
      }
    }
  }
  if (suspend) return result();
  if (unsupported || (leg === "west" && passage?.cleared && revision !== passage.revision)) {
    record("uncertain", leg);
    return result();
  }

  const action = row?.instruction.actions[row.next];
  function reached(place: Leg, spend = true) {
    if (spend) {
      if (!row || !action || action.limit !== place) return record("uncertain", place);
      const next = consume(ledger, row.instruction, action);
      if (next === ledger) return record("uncertain", place);
      ledger = next;
    }
    leg = place;
    record("reached", place);
  }
  function branch(place: "a2" | "b1" | "c1", via: "A" | "B" | "C") {
    leg = place;
    if (!row || !action || action.kind !== "taxi" || checkAction(ledger, row.instruction, action) !== "available") {
      record("uncertain", place);
    } else record(action.at === via ? "reached" : "deviation", place);
  }

  const north = to.northM;
  const east = to.eastM;
  const alpha = onTaxiway(extent, "A");
  switch (leg) {
    case "park":
    case "west":
    case "clear":
      if (!alpha || east < sample.from.eastM) record("uncertain", leg);
      else if (leg === "park" && east >= points.west[0]) reached("west");
      else if (leg === "west" && east >= points.clear[0]) {
        if (passage?.cleared && revision === passage.revision) reached("clear");
        else record("uncertain", "a18e");
      } else if (leg === "clear" && east >= points.east[0]) {
        // G1 has one uninterrupted Alpha term through this junction.
        reached("east", action?.limit !== "corner");
      }
      break;
    case "east":
    case "corner": {
      // While the rectangle straddles the fork, either branch may still
      // be possible. Wait for measured separation from the other taxiway.
      const northbound = sample.after[1] > points.east[1] + taxiwayWidthM / 2;
      if (east < sample.from.eastM || north < sample.from.northM
        || (leg === "corner" && sample.after[0] > points.b[0] + taxiwayWidthM / 2)) {
        record("uncertain", leg);
      } else if (leg === "east" && sample.after[0] > points.c[0] + taxiwayWidthM / 2) {
        if (alpha) branch("a2", "A");
        else record("uncertain", leg);
      } else if (northbound) {
        if (leg === "east" && onTaxiway(sample.after, "C")) branch("c1", "C");
        else if (leg === "corner" && onTaxiway(sample.after, "B")) branch("b1", "B");
        else record("uncertain", leg);
      }
      break;
    }
    case "a2":
      if (!alpha || east < sample.from.eastM) record("uncertain", leg);
      else if (east >= points.corner[0]) reached("corner");
      break;
    case "b1":
    case "c1":
      if (north < sample.from.northM || !onTaxiway(extent, leg === "b1" ? "B" : "C")) record("uncertain", leg);
      else if (north >= points.b[1]) reached(leg === "b1" ? "b" : "c");
      break;
    case "b":
    case "c":
      if (north < sample.from.northM || !onTaxiway(extent, leg === "b" ? "B" : "C")) record("uncertain", leg);
  }

  if (!suspend && to.speedMps === 0 && sample.from.speedMps > 0) {
    const current = active(ledger);
    const stop = current?.instruction.actions[current.next];
    if (stop?.kind === "holdShort" && stop.from === leg && current?.acknowledged) {
      const line = leg === "west" ? "a18w" : leg === "b" ? "b27" : "c27";
      if (stop.limit === line && !ledger.some(entry => !entry.retiredBy && entry.delivery !== "received")) {
        // The cursor alone cannot establish which side of the line we are on.
        const near = leg === "west" ? east >= points.west[0] && sample.after[2] < field.holds.a18w.line[0] && !passage
          : north >= points.b[1] && sample.after[3] < field.holds.b27.line[1];
        record(near ? "hold" : "uncertain", line);
        return result();
      }
    }
    record("stopped", leg);
  }
  return result();
}

// Bind the result to the exact authority that the sweeps were measured
// against. A host cannot apply it after a same-tick withdrawal.
export type Assessment = Evaluation & Readonly<{ against: ClearanceLedger }>;
export function assessTaxi(track: Track, ledger: ClearanceLedger, tick: number, pieces: readonly SurfaceSweep[]): Assessment {
  const against = ledger;
  const samples = tick === track.tick + 1 && Number.isSafeInteger(tick) && measureTick(track.aircraft, pieces);
  if (!samples) {
    const row = active(ledger);
    const revision = row?.instruction.revision ?? null;
    return { against, track, ledger, suspend: true, events: [
      { tick, revision, received: row?.delivery === "received", kind: "uncertain", place: track.leg, sample: null },
    ] };
  }
  const events: Movement[] = [];
  let suspend = false;
  for (const sample of samples) {
    const measured = measurePiece(track, ledger, tick, sample, suspend);
    events.push(...measured.events);
    suspend ||= measured.suspend;
    track = measured.track;
    ledger = measured.ledger;
  }
  return { against, track, ledger, events, suspend };
}

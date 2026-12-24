// The parent advances exactly one selected phase for each physical interval.
// All handoffs below inspect T−1. They neither move the plane nor run time.
import { closedTraffic } from "../arrivalRadio";
import type { World as CrossWorld } from "../crossCountry";
import { nextStation, type Alder } from "../crossCountry/arrival";
import { beginLog } from "../crossCountry/navigation";
import { beginReturn, type Transit } from "../crossCountry/transit";
import { departed } from "../departureRadio";
import { field } from "../fixtures/localLesson";
import { beginArrival } from "../inboundPhase/approach";
import { climbAim } from "../inboundPhase/guide";
import { returnRadio } from "../inboundPhase/radio";
import { moveTraffic, type Traffic } from "../inboundPhase/traffic";
import { scene } from "../inboundPhase/view";
import type { OutboundCommand, OutboundEvent } from "../outboundPhase";
import { steady } from "../outboundPhase/navigation";
import { reviewRadio } from "../outboundPhase/radio";
import { advance, begin, command, neutral, stage, stamp, view, type Sortie } from "../outboundPhase/sortie";
import type { Neighbor } from "../outboundPhase/traffic";
import type { Evidence, Model } from "../session";
import { contact } from "../trafficView";
import { readyAtBravo, type Bravo } from "./ground";

export type DepartureRun = Pick<Bravo, "traffic" | "route"> & Readonly<{ sortie: Sortie }>;

// Adapt the actual three shapes to the departure controller. A stopped
// leader on Delta is still present and is not the old departing aircraft.
function picture({ targets, status }: Traffic): Neighbor {
  return {
    targets, air: null, departurePath: status !== "clear",
    protected27: targets.shapes.some(shape => contact(shape, "27") !== "outside"),
    protected18: targets.shapes.some(shape => contact(shape, "18") !== "outside"),
  };
}

export function beginAgain(bravo: Bravo, tick: number): DepartureRun | string {
  if (!readyAtBravo(bravo) || bravo.ramp.track.tick !== tick - 1) {
    return "Check the complete stop at Bravo, aircraft configuration and Ground exchange.";
  }
  const { ramp, route, traffic } = bravo;
  const sortie = begin(ramp, "normal", tick, { traffic: picture(traffic), route });
  const plane = nextStation(sortie.plane);
  return typeof plane === "string" ? plane : { route, traffic, sortie: { ...sortie, plane } };
}

export function releaseAgain(run: DepartureRun): DepartureRun {
  return { ...run, sortie: neutral(run.sortie) };
}

export const changeAgain: Model<DepartureRun, OutboundCommand, OutboundEvent>["change"] = (run, action, tick) => {
  const { sortie: previous } = run;
  if (previous.limitation) return { world: run, suspend: true };
  if (action.source === "model") return { world: run };
  let { traffic } = run;
  let sortie: Sortie;
  const evidence: Evidence[] = [];
  if (action.source === "pilot") {
    const c = action.command;
    // The practice-area climb exercise and early return to Quarry belong
    // to Local flight. They cannot change this student's route.
    if (tick === previous.beganAt || ["beginClimb", "climbBrief", "level", "skip", "return"].includes(c.kind)) {
      return { world: run };
    }
    sortie = command(previous, c, tick);
    if (sortie === previous) return { world: run };
    const declined = sortie.parkingDecline;
    evidence.push(declined && declined !== previous.parkingDecline ? declined.evidence
      : { source: "pilot", kind: c.kind, entity: "own" });
  } else {
    const next = moveTraffic(traffic, tick, previous.plane.vehicle.sample.weather);
    sortie = advance(previous, tick, picture(next));
    if (sortie.plane.vehicle.sample.tick === tick) traffic = next;
  }
  for (const event of sortie.events.slice(previous.events.length)) {
    evidence.push({ source: "aircraft", kind: "measurement", entity: event.detail, data: { observed: event.tick } });
  }
  return { world: { ...run, traffic, sortie }, evidence, suspend: !!sortie.limitation };
};

export function observeAgain({ route, sortie }: DepartureRun) {
  const seat = view(sortie);
  const picture = seat.picture && seat.picture.tick === seat.targets.tick ? { ...seat.picture, weather: scene } : null;
  return { route, stage: stage(sortie), seat: { ...seat, picture } };
}

export function reviewAgain({ route, sortie }: DepartureRun) {
  const { beganAt, plane, radio, events, limitation } = sortie;
  const unresolved = limitation ? [limitation] : [];
  if (plane.reject) unresolved.push("Rejected takeoff. Review the stop and runway occupancy.");
  else if (plane.vehicle.mode !== "air") unresolved.push("Positive climb not established.");
  // Revisions in the standalone lesson explain its scripted cancellation.
  // Here even a pilot row could carry the revision of an unheard reply.
  const tower = reviewRadio(radio).map(row => row.speaker === "Tower" && row.status === "received"
    ? row : { ...row, revision: null, addressedTo: null });
  return { route, beganAt, tower, events: [...events, stamp(plane, "Last departure sample")], unresolved };
}

function transfer(run: DepartureRun, tick: number) {
  const { sortie: { radio, plane, limitation }, traffic, route } = run;
  const v = plane.vehicle;
  if (limitation || v.mode !== "air" || plane.reject || !plane.releaseAt || !departed(radio.tower, route)
    || v.sample.tick !== tick - 1 || v.sample.indications.tick !== tick - 1
    || traffic.targets.tick !== tick - 1 || radio.air.tick !== tick - 1) {
    return "Check the departure, liftoff and positive climb.";
  }
  if (radio.tower.pending.pilot || radio.tower.pending.tower || radio.air.pending.some(s => s.transmission.source !== "atis")) {
    return "Finish the current transmission before changing phases.";
  }
  if (plane.leveling || plane.manual.pitch || plane.manual.roll || Object.keys(plane.pending).length) {
    return "Release the yoke and let the last control change settle.";
  }
  const next = nextStation(plane);
  return typeof next === "string" ? next : { plane: next, sample: v.sample };
}

export function joinPattern(run: DepartureRun, tick: number): Alder | string {
  if (run.route !== "pattern") return "The selected departure is for Copper Lake.";
  const flight = transfer(run, tick);
  if (typeof flight === "string") return flight;
  const { plane, sample: { air } } = flight;
  const [x, y, z] = air.positionM;
  if (x < -3600 || Math.abs(y) > 180 || Math.abs(air.courseTrueDeg - 270) > 3
    || z <= 0 || air.groundMps[2] <= 0 || air.slow || air.highAlpha || Math.abs(air.bankDeg) > 5) {
    return "Check for a straight positive climb on runway heading before leaving upwind.";
  }
  const { sortie, traffic } = run;
  const receiver = returnRadio(sortie.radio);
  const approach = beginArrival(plane, receiver, traffic, sortie.nav.book, "normal", tick);
  const tower = closedTraffic(receiver.tower, sortie.radio.tower, tick);
  if (!approach || !tower) return "Check the closed traffic request and aircraft configuration.";
  const inbound = {
    ...approach, radio: { ...receiver, tower }, assisted: true, guide: "climb" as const, climb: climbAim(air),
    events: [stamp(plane, "Climb assistance · New circuit")],
  };
  return { previous: { inbound }, planned: null, choices: [], omittedChoices: 0, home: null };
}

export function beginHomeward(run: DepartureRun, tick: number): CrossWorld | string {
  if (run.route !== "home") return "The selected departure is for left closed traffic.";
  const handoff = transfer(run, tick);
  if (typeof handoff === "string") return handoff;
  const { plane, sample } = handoff;
  const [x, y, z] = sample.air.positionM;
  const altitude = field.elevationFtMsl + z / .3048;
  if (!steady(sample) || Math.abs(altitude - 3000) > 150) {
    return "Settle near 3,000 ft MSL. Recheck wings level, vertical speed and airspeed.";
  }
  if (Math.abs(sample.air.courseTrueDeg - 270) > 15 || x > -4 * 1852 || x < -7 * 1852 || Math.abs(y) > 1852) {
    return "Check Bridge on the chart. Fly west 4–7 NM from the field within 1 NM of the extended centerline.";
  }
  const { sortie, traffic } = run;
  const flight = beginReturn(plane, sortie.radio, traffic);
  return {
    beganAt: traffic.beganAt, trial: "normal", brief: "",
    log: beginLog(sample.tick, [x, y], sample.systems.fuelL, "copper"),
    active: { stage: "transit", flight },
  };
}

/** Last complete controller words received, never a readback assessment. */
export function returnService(flight: Transit) {
  return flight.radio.home?.lastHeard ?? null;
}

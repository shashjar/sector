import { parkingNotice } from "../cockpit";
import { groundWeather } from "../ground";
import { instruments } from "../outboundPhase/aircraft";
import { stamp } from "../outboundPhase/sortie";
import { noteVersions } from "../parkedLesson";
import type { Approach } from "./approach";
import { armed } from "./guide";
import { available, position } from "./geometry";
import { information, receiver, reviewCalls } from "./radio";
import type { ArrivalReview, InboundSeat, Runway } from "./types";

// Both issues have the same wind and visibility. Keep their identity,
// time and notice out of the outside renderer and the pilot projection.
export const scene = {
  ...groundWeather, observation: { ...groundWeather.observation, notice: undefined },
  report: { ...groundWeather.report, notice: undefined, code: "", time: "" },
};

export function view(w: Approach): InboundSeat {
  const { radio, plane, pattern, traffic, guide, wheels, limitation, notebook } = w;
  const { surface, settings, picture, reading } = instruments(plane);
  const { pitch, roll } = pattern.flight.controls;
  const controls = guide === "off" ? settings.controls : { ...settings.controls, pitch, roll };
  const { point } = position(pattern);
  const positionHelp = !w.help ? "off" : point === "quarry" || point === "abeam" ? point
    : point === "midpoint" ? "midfield" : "between";
  const terminal = !!wheels || !!limitation;
  const circuit = radio.tower.previous.length + 1;
  const last = w.identifications.at(-1);
  return {
    ...receiver(radio), notebook, beganAt: traffic.beganAt, settings: { ...settings, controls },
    picture: picture && picture.tick === traffic.targets.tick ? { ...picture, controls, weather: scene } : null,
    surface, motion: plane.vehicle.mode, reading, com: reading.readings.com, targets: traffic.targets,
    canTurn: false, turning: false, leveling: plane.leveling, inFlight: !wheels,
    rollAt: plane.rollAt, releaseAt: plane.releaseAt, limitation,
    notice: parkingNotice(w.parkingDecline, traffic.targets.tick) ?? w.notice,
    arrival: {
      beganAt: w.beganAt, circuit, guide, armed: !terminal && armed(pattern, guide), positionHelp,
      unsure: last?.circuit === circuit && last.runway === null && !pattern.going,
      availableGuide: terminal ? [] : available(pattern, guide, !!w.quarry, radio.tower.departure),
      leg: pattern.route.leg, descent: w.plans.at(-1) ?? null, descentFull: w.plans.length >= noteVersions,
      identified: pattern.identified as Runway | null, goingAround: !!pattern.going, landed: !!wheels,
    },
  };
}

export function compare(w: Approach): ArrivalReview {
  const { pattern, plane, radio, beganAt, plans, trial, identifications } = w;
  const info = information(radio);
  const unresolved: string[] = [];
  if (w.limitation) unresolved.push(w.limitation);
  if (!plans.length) unresolved.push("No descent plan recorded.");
  if (!info.currentHeard) unresolved.push("Current information not received in full.");
  if (!info.currentCopy) unresolved.push("No written note linked to a current complete report.");
  if (!radio.tower.departure && !info.acknowledged) unresolved.push("Current information code not confirmed on the inbound call.");
  if (!w.wheels) unresolved.push("No confirmed landing.");
  if (pattern.identified !== "27") unresolved.push("Runway 27 identification open.");
  const end = pattern.end?.kind === "intersection" ? pattern.end : null;
  const touchdown = end ? {
    tick: end.tick, fraction: end.contact.airFraction, sinkMps: -end.contact.sample.groundMps[2],
    speedMps: end.contact.sample.airspeedMps, reason: end.reason ?? (w.wheels ? null : w.limitation),
  } : null;
  return {
    beganAt, trial, assisted: w.assisted, plans, identifications,
    calls: reviewCalls(radio), information: info, copies: radio.ground.copies,
    events: [...w.events, stamp(plane, "Last measured sample")],
    circuits: radio.tower.previous.length + 1, permissions: w.permissions, trafficReports: radio.reports, touchdown, unresolved,
  };
}

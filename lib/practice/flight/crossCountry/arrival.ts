import { discardAirtime } from "../airtime";
import { startArrival } from "../arrivalRadio";
import { routeCom } from "../com";
import { services, type Point } from "../fixtures/localLesson";
import { continueLanding, releaseLanding, type LandingFlow } from "../homePhase";
import { continueApproach } from "../inboundPhase";
import { beginArrival, neutral, type Approach } from "../inboundPhase/approach";
import type { Radio } from "../inboundPhase/radio";
import { encounter } from "../inboundPhase/traffic";
import { openBook } from "../outboundPhase/navigation";
import { startCopper, type Copper } from "./copper";
import { services as copper } from "./copper/field";
import { copperIssue } from "./copperWeather";
import type { Destination } from "./navigation";
import type { Transit } from "./transit";
import { carrier, covered, reviseAt, type Trial } from "./weather";

export type Alder = LandingFlow<{ inbound: Approach }>;
export type Arrival = { stage: "alder"; landing: Alder } | { stage: "copper"; landing: Copper };

// A release queued behind a station change belongs to the outgoing seat.
// End a momentary glance here. Require explicit release for physical inputs,
// leaving latched settings, trim, aircraft and receiver samples untouched.
export function nextStation(plane: Transit["plane"]) {
  const { ptt, brake, rudder } = plane.manual;
  if (ptt || brake || rudder) return "Release Transmit and the pedals, or pause to center held controls.";
  return plane.look ? { ...plane, look: 0 } : plane;
}

export function enter(s: Transit, destination: Destination, trial: Trial, tick: number, beganAt: number): Arrival | string {
  const { radio: r } = s;
  const plane = nextStation(s.plane);
  if (typeof plane === "string") return plane;
  const { vehicle } = plane;
  const noExchange = "Check the Center exchange and frequency readback before changing stations.";
  if (s.course !== null || plane.leveling || plane.manual.pitch || plane.manual.roll || Object.keys(plane.pending).length) {
    return "Take control and settle the airplane before beginning arrival.";
  }
  if (vehicle.mode !== "air" || r.air.tick !== tick - 1 || vehicle.sample.tick !== tick - 1 || r.pilot || r.prompt
    || r.transfer?.destination !== destination || (destination === "alder" && trial === "closure" && tick - beganAt >= reviseAt)) {
    return noExchange;
  }
  const { air: sample, indications } = vehicle.sample;
  const service = destination === "alder" ? services : copper;
  if (routeCom(indications.stack.com).transmit?.channelKHz !== service.tower.channelKHz) {
    return "Check the active transmitter and Tower frequency.";
  }
  const point: Point = [sample.positionM[0], sample.positionM[1]];
  const outside = "Outside the supported arrival entry. Keep flying and reassess the chart.";
  if (!covered(point, destination)) return outside;
  let { air } = r;
  // Leave the current destination's in-flight report and receiver
  // generation intact. An unrelated, inaudible slot can be retired only
  // if none of its words ever reached the seat.
  for (const slot of air.pending) {
    const tx = slot.transmission;
    if (tx.source !== "atis") return noExchange;
    if (tx.channelKHz === service.atis.channelKHz) continue;
    if (slot.inRange) return "Keep flying and finish the radio change before arrival.";
    air = discardAirtime(air, tx);
  }
  const { captions, submitted, notes, busy, turn } = r;
  const receiver = { air, captions, submitted, notes, busy };
  if (destination === "copper") {
    const copies = r.desk.copies.filter(c => c.destination === destination);
    const landing = startCopper({ ...receiver, plane, turn, copies, issue: copperIssue, heardAt: r.desk.copperAt });
    return landing ? { stage: "copper", landing } : outside;
  }
  if (!("crossing" in s.traffic)) return outside;
  const radio: Radio = {
    ...receiver, tower: { ...startArrival("return"), tick: air.tick }, origin: tick,
    turn: { sequence: turn.sequence + 1 }, ground: r.desk.alder, queued: null, changed: null,
    entryCall: null, lostAt: null, reports: [], others: [], notice: null,
  };
  const traffic = encounter(s.traffic, beganAt, sample, "normal");
  const inbound = beginArrival(plane, radio, traffic, openBook().book, "normal", tick);
  return inbound ? {
    stage: "alder", landing: { previous: { inbound }, planned: null, choices: [], omittedChoices: 0, home: null },
  } : outside;
}

export function releaseAlder(w: Alder) {
  return releaseLanding(w, p => ({ inbound: neutral(p.inbound) }));
}

export function changeAlder(w: Alder, action: Parameters<typeof continueLanding>[1], tick: number, draw: () => number) {
  return continueLanding(w, action, tick, draw, (previous, input, tick) => {
    const [x, y] = previous.inbound.pattern.flight.air.positionM;
    return continueApproach(previous, input, tick, tx => covered([x, y], "alder") && carrier([x, y], tx));
  });
}

// Private, stepped views of the original SEC-050 tracks. Observer positions
// are separate inspection samples. No pose is a respawn or a landing grant.
import { scheduleAirtime, startAirtime, stepAirtime, type Caption } from "../airtime";
import { changeArrival, startArrival, type ArrivalEvent, type ArrivalTransmission } from "../arrivalRadio";
import { changeCom, startCom } from "../com";
import { field, services, weather } from "../fixtures/localLesson";
import { panelSample } from "../interior/panel";
import type { SeatSnapshot } from "../interior/seat";
import {
  arrivalTraffic, hearNeighbor, startNeighbors, stepNeighbors, type NeighborCall, type Neighbors,
} from "../neighbors";
import { stepMs } from "../session";
import { runningSystems } from "../systems";
import { prepareWeather } from "../weather";
import type { Observer } from "./protection";

export const studies = {
  bravo: { title: "Bravo", times: [18.75, 29.95, 30] },
  downwind: { title: "Downwind", times: [172.95, 185, 195.35] },
  pass: { title: "Overflight", times: [250.45, 271.70, 278.85, 315, 342.50] },
  final: { title: "Final", times: [342.50] },
} as const;
export type Study = keyof typeof studies;
type Recording = Readonly<{ traffic: Neighbors; caption?: Caption; gap?: Caption }>;
type Signal = ArrivalTransmission | NeighborCall;
const pilot = new Map([
  [1, "Alder Bend Tower, Skyhawk 734KT, over the quarry, inbound for a full stop."],
  [209, "Left downwind Runway 27, report midfield, N734KT."],
  [3700, "Midfield left downwind Runway 27, request full stop, N734KT."],
]);
const tower = changeCom(startCom(), { kind: "mic", com: 2 });
const frames = new Set(Object.values(studies).flatMap(study => study.times.map(t => t * 1000 / stepMs)));

/** Excerpt through Tower's sequencing call. No simulated pilot report of a
 * sighting. A gap during “final” affects only the words actually heard. */
export function recording(exit: Neighbors["exit"], interrupted: boolean) {
  let traffic = startNeighbors(0, exit), arrival = startArrival();
  let air = startAirtime<Signal>();
  const clip: Record<number, Recording> = {};
  const stop = Math.max(...frames);
  for (let tick = 1; tick <= stop; ++tick) {
    const result = stepNeighbors(traffic, tick);
    traffic = result.neighbors;
    const apply = (event: ArrivalEvent) => { arrival = changeArrival(arrival, event, tick); };
    if (tick <= 3907) {
      apply({ kind: "traffic", traffic: arrivalTraffic(traffic) });
      if (tick === 1) apply({ kind: "position", fix: { point: "quarry" } });
      if (tick === 3700) apply({ kind: "position", fix: { point: "midpoint", side: "left", runway: "27" } });
      const text = pilot.get(tick);
      if (text) apply({ kind: "call", text, channelKHz: services.tower.channelKHz, turn: arrival.turn });
    }
    for (const tx of [arrival.pending.pilot, arrival.pending.tower, result.call]) {
      if (tx) air = scheduleAirtime(air, tx, tower);
    }
    const heard = stepAirtime(air, tick, tower, tx =>
      !(interrupted && tx.source === "other" && tick >= 3428 && tick < 3436));
    air = heard.air;
    for (const item of heard.deliveries) {
      const { transmission, receipt } = item;
      if (transmission.source === "other") traffic = hearNeighbor(traffic, item);
      else apply({ kind: "delivery", transmission, receipt });
    }
    if (frames.has(tick)) {
      clip[tick * stepMs / 1000] = {
        traffic, caption: heard.captions.at(-1), gap: air.history.findLast(line => line.notice !== null),
      };
    }
  }
  return Object.freeze(clip);
}

export function observer(study: Study, seconds: number): Observer {
  if (!(studies[study].times as readonly number[]).includes(seconds)) throw new RangeError("Unsupported observer time");
  const tick = seconds * 1000 / stepMs;
  const z = (field.pattern.altitudeFtMsl - field.elevationFtMsl) * .3048;
  if (study === "bravo") return { tick, onGround: true, pose: {
    positionM: [...field.points.b, 0], headingTrueDeg: 0, pitchDeg: 0, bankDeg: 0,
  } };
  if (study === "final") {
    const slope = Math.PI / 60;
    const x = field.pattern.final[0] - (seconds - 315) * 32 * Math.cos(slope);
    return { tick, onGround: false, checking: "27", pose: {
      positionM: [x, 0, (x - field.points.rollout[0]) * Math.tan(slope)],
      headingTrueDeg: 270, pitchDeg: 4.798631, bankDeg: 0,
    } };
  }
  const east = study === "downwind";
  return { tick, onGround: false, pose: {
    positionM: east ? [(seconds - 185) * 45, field.pattern.midpoint[1], z] : [2910 - (seconds - 250.45) * 45, 0, z],
    headingTrueDeg: east ? 90 : 270, pitchDeg: 3, bankDeg: 0,
  } };
}

const plan = prepareWeather({ startUtcSec: 18 * 3600, issues: [{ tick: 0, conditions: weather }] });
if (!plan.ok) throw new RangeError(plan.path);
const conditions = plan.timeline[0];

export function sample({ tick, pose, onGround, checking }: Observer): SeatSnapshot {
  const final = !onGround && checking === "27";
  const indication = panelSample(onGround ? "ready" : final ? "approach" : "cruise");
  const headingMagDeg = (pose.headingTrueDeg - field.variationEastDeg + 360) % 360;
  return {
    tick, pose, weather: conditions,
    controls: {
      ...runningSystems().controls, parkingBrake: onGround, throttle: onGround ? 0 : final ? .1 : .5,
      flapsDeg: final ? 20 : 0, pitch: 0, rudder: 0, roll: 0, brake: 0, trim: final ? .272006 : 0, ptt: false,
    },
    indications: {
      ...indication, com: tower, headingMagDeg, compassMagDeg: headingMagDeg,
      altitudeFtMsl: field.elevationFtMsl + pose.positionM[2] / .3048,
    },
  };
}

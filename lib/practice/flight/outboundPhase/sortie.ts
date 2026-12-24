import { declinedParkingSet, parkingNotice, type ParkingDecline } from "../cockpit";
import { routeCom } from "../com";
import { field, services } from "../fixtures/localLesson";
import { groundWeather, observeGround } from "../ground";
import { instrumentSeat } from "../indications";
import { practiceHold } from "../rampPhase";
import type { World as Ramp } from "../rampPhase/state";
import { adjust, canSteer, enter, fly, instruments, onSurface, pilotControl, prepareTaxi, release,
  roll, transfer, type Plane } from "./aircraft";
import { decide, elapsed, exercising, goals, navigate, openBook, steady, type Navigation } from "./navigation";
import { advanceRadio, handoff, observeRadio, reviewRadio, submitRadio, type Radio } from "./radio";
import { otherAircraft, type Neighbor } from "./traffic";
import type { Checkpoint, DepartureTrial, OutboundCommand, OutboundSeat, Stage } from "./types";

export type Sortie = Readonly<{
  beganAt: number;
  levelRequests: number;
  trial: DepartureTrial;
  plane: Plane;
  radio: Radio;
  traffic: Neighbor;
  nav: Navigation;
  events: readonly Checkpoint[];
  notice: string | null;
  parkingDecline?: ParkingDecline;
  limitation: string | null;
}>;

export function ready(r: Ramp) {
  const { airplane: a, track, station, instruments } = r;
  const row = station.ground.ledger.find(row => row.instruction.scope === "movement" && !row.retiredBy);
  const hold = row?.instruction.actions[row.next];
  return !r.cold && !r.changed && !a.assist && !a.manual.pitch && !a.manual.roll && !a.manual.rudder
    && a.systems.engine.kind === "running" && !a.systems.controls.throttle && !a.manual.trim
    && !a.systems.flapsDeg && !a.systems.controls.flapsDeg && !Object.keys(a.pending).length
    && station.air.tick === track.tick && instruments.tick === track.tick && track.aircraft.speedMps === 0
    && hold?.kind === "holdShort" && hold.from === "b" && hold.runway === "27" && hold.limit === "b27"
    && practiceHold(r) === "b";
}

// A few recorded measurements, never a second motion model or a feed for
// the live chart. Any terminal attempted step retains the last good sample.
export function stamp(plane: Plane, detail: string): Checkpoint {
  const { vehicle: { sample } } = plane;
  const { positionM, stack } = sample.indications;
  const p = instrumentSeat(sample.indications).readings;
  const height = "air" in sample ? sample.air.positionM[2] :
    "motion" in sample && sample.motion.kind === "air" ? sample.motion.air.positionM[2] : 0;
  return {
    tick: sample.tick, detail, eastM: positionM[0], northM: positionM[1],
    altitudeFtMsl: field.elevationFtMsl + height / .3048, indicatedFtMsl: p.altitudeFtMsl,
    airspeedKt: p.airspeedKt, headingMagDeg: p.headingMagDeg, fuelL: sample.systems.fuelL,
    channelKHz: routeCom(stack.com).transmit?.channelKHz ?? null,
  };
}

export function begin(ramp: Ramp, trial: DepartureTrial, tick: number,
  continued?: { traffic: Neighbor; route: "pattern" | "home" }): Sortie {
  const plane = transfer(ramp);
  return {
    beganAt: tick, levelRequests: 0, trial, plane, radio: handoff(ramp.station, continued?.route), nav: openBook(),
    traffic: continued?.traffic ?? otherAircraft(tick, tick, groundWeather), notice: null, limitation: null,
    events: [stamp(plane, continued ? "Bravo hold · New departure" : "Bravo hold · N347KT lined up on 27")],
  };
}

function leveling(plane: Plane, detail: string) {
  const v = plane.vehicle;
  const bank = v.mode === "air" ? v.sample.air.bankDeg : 0;
  return stamp(plane, "Level wings · " + detail + " · " + Math.abs(bank).toFixed(2) + "°"
    + (Math.abs(bank) < 1e-10 ? "" : bank < 0 ? " left" : " right"));
}

export function neutral(w: Sortie): Sortie {
  const events = w.plane.leveling ? [...w.events, leveling(w.plane, w.limitation ? "Limit" : "Paused")] : w.events;
  return { ...w, plane: release(w.plane), events };
}

export function command(w: Sortie, c: OutboundCommand, tick: number): Sortie {
  const { plane: p, radio, nav } = w;
  const { vehicle: v } = p;
  const changed = (plane: Plane) => plane === p ? w : { ...w, plane, notice: null };
  switch (c.kind) {
    case "control": {
      const plane = pilotControl(p, c);
      if (!plane) {
        const parkingDecline = declinedParkingSet(c, onSurface(p)?.speedMps ?? null, tick);
        return parkingDecline ? { ...w, parkingDecline }
          : { ...w, limitation: "Unsupported control. Review the last measured sample." };
      }
      if (p.leveling && !plane.leveling) {
        return { ...changed(plane), events: [...w.events, leveling(plane, "Manual input")] };
      }
      return plane === p ? { ...w, notice: "This control is unavailable in this phase." } : changed(plane);
    }
    case "turn":
      if (c.active === false && p.turning) return changed({ ...p, turning: false });
      return c.active === true && canSteer(p) ? changed({ ...p, turning: true }) : w;
    case "wingsLevel":
      if (v.mode !== "air" || p.leveling) return w;
      if (p.manual.roll) return { ...w, notice: "Release manual roll first." };
      if (Math.abs(v.sample.air.bankDeg) <= 1e-10) return { ...w, notice: "Already wings level." };
      if (w.levelRequests >= 64) return { ...w, notice: "Assist record full. Roll manually." };
      return {
        ...changed({ ...p, leveling: true }), levelRequests: w.levelRequests + 1,
        events: [...w.events, leveling(p, "Requested")],
      };
    case "reject":
      return !p.reject && v.mode === "runway" && v.sample.roll && onSurface(p)
        ? changed({ ...p, reject: true }) : w;
    case "com": case "instrument":
      return changed(adjust(p, c.kind === "com" ? c : c.action));
    case "note": case "call": case "copy": {
      const next = submitRadio(radio, c, tick, v.sample.indications.stack.com);
      return next === radio ? w : { ...w, radio: next };
    }
    case "address": {
      const { book } = nav;
      if (!["own", "other", "unsure"].includes(c.answer) || book.addresses.some(a => a.tick === c.tick)
        || c.tick < w.beganAt || !radio.captions.some(line =>
          line.tick === c.tick && line.text.trim() && line.channelKHz === services.tower.channelKHz)) return w;
      const addresses = [...book.addresses, { answer: c.answer, tick: c.tick }];
      return { ...w, nav: { ...nav, book: { ...book, addresses } } };
    }
    case "mark": case "climbBrief": case "beginClimb": case "level": case "skip": case "return": {
      if (v.mode !== "air") return w;
      const next = decide(nav, c, v.sample, v.sample.tick);
      if (next === nav) return c.kind === "beginClimb" ? {
        ...w, notice: "Exercise entry unconfirmed. Check position, steady flight near 3,000 ft and your brief, or return early.",
      } : w;
      const detail = c.kind === "beginClimb" ? "Began climb exercise" : c.kind === "level" ? "Marked level-off" :
        c.kind === "skip" ? "Exercise set aside" : c.kind === "return" ? "Planned return" :
        c.kind === "mark" ? c.landmark + (c.seen ? " · Reported in sight" : " · Uncertain") : null;
      const events = detail ? [...w.events, stamp(p, detail)] : w.events;
      if (c.kind === "return" && p.leveling) {
        return { ...w, nav: next, notice: null, plane: { ...p, leveling: false },
          events: [...events, leveling(p, "Return planned")] };
      }
      return { ...w, nav: next, notice: null, events };
    }
    default: return w;
  }
}

export function advance(w: Sortie, tick: number, continued?: Neighbor): Sortie {
  const { plane: p, traffic: last } = w;
  const v = p.vehicle;
  if (w.radio.tower.itinerary && continued?.targets.tick !== tick) {
    return { ...w, limitation: "Departure traffic sample unavailable." };
  }
  const traffic = continued ?? (tick === last.targets.tick ? last : otherAircraft(tick, w.beganAt, v.sample.weather, last));
  const occupancy = traffic.protected27 || traffic.protected18 ? "occupied" : traffic.departurePath ? "unknown" : "clear";
  // The pending mechanical step gives the true COM power at this instant.
  // Only after the radio step may it be compared to the live authority.
  const taxi = v.mode === "taxi" ? prepareTaxi(p) : null;
  const com = (taxi?.sample ?? v.sample).indications.stack.com;
  const channel = advanceRadio(w.radio, tick, com, occupancy, w.trial === "cancel", p.rollAt, !p.enteredAt);
  const moved = v.mode === "taxi" ? enter(p, channel.tower, taxi)
    : v.mode === "runway" ? roll(p, v.sample, channel.tower, w.trial === "power")
    : fly(p, v.sample, channel.tower, exercising(w.nav));
  const { plane, tower, events } = moved;
  if (plane.vehicle.sample.tick !== tick) {
    // An unsupported attempt supplies no matching aircraft observation.
    // Keep the last complete radio, instruments and outside sample together.
    const limitation = moved.limit ?? "No complete sample for this step.";
    return { ...w, limitation, events: [...w.events, stamp(p, limitation)] };
  }
  const radio = { ...channel, tower };
  let { nav } = w, limitation = moved.limit;
  if (!continued && last.protected27 && !traffic.protected27) events.push("N347KT airborne · 27 surface clear");
  if (!continued && last.departurePath && !traffic.departurePath) events.push("N347KT passed the west end");
  if (v.mode === "air" && plane.vehicle.mode === "air") {
    nav = navigate(nav, v.sample, plane.vehicle.sample, events);
    if (elapsed(nav, plane.vehicle.sample)) limitation ??= "Two-minute climb exercise boundary.";
  }
  if (observeGround(radio.ground).ended) {
    limitation ??= "End of the local information record.";
  }
  if (tower.ended) limitation ??= "End of the Tower record.";
  if (p.leveling && !plane.leveling) events.push("Level wings · Completed · 0.00°");
  if (limitation) events.push(limitation);
  return {
    ...w, plane, radio, nav, traffic, limitation,
    parkingDecline: onSurface(plane)?.speedMps === 0 ? undefined : w.parkingDecline,
    events: events.length ? [...w.events, ...events.map(detail => stamp(plane, detail))] : w.events,
  };
}

export function stage(w: Sortie): Stage {
  const { plane: p, nav } = w;
  if (w.limitation) return "stopped";
  const { vehicle: v } = p;
  if (v.mode === "taxi") return p.enteredAt || v.sample.surface.speedMps ? "entry" : "hold";
  if (v.mode === "runway") return p.reject ? "rejecting" : p.releaseAt ? "climbing" : p.rollAt ? "rolling" : "aligned";
  if (nav.book.plan) return "return";
  if (exercising(nav)) return "exercise";
  return steady(v.sample) ? "cruise" : "climbing";
}

export function view(w: Sortie): OutboundSeat {
  const { plane, traffic, nav, beganAt, limitation, notice } = w;
  const { rollAt, releaseAt, turning } = plane;
  const panel = instruments(plane);
  const recovering = !limitation && plane.vehicle.mode === "taxi" && w.radio.tower.position === "aligned";
  return {
    ...panel, ...observeRadio(w.radio), com: panel.reading.readings.com, targets: traffic.targets, notebook: nav.book,
    canTurn: canSteer(plane), turning, leveling: plane.leveling, inFlight: plane.vehicle.mode === "air",
    beganAt, rollAt, releaseAt, limitation, motion: plane.vehicle.mode,
    notice: recovering ? "Stay stopped. Check battery, alternator and avionics. Wait for startup."
      : parkingNotice(w.parkingDecline, plane.vehicle.sample.tick) ?? notice,
  };
}

export function review(w: Sortie) {
  const { nav, events, trial, plane } = w;
  const tower = reviewRadio(w.radio);
  const unresolved = goals(nav);
  const addressed = nav.book.addresses.some(a => a.answer === "other" && tower.some(t =>
    t.finished === a.tick && t.addressedTo === "other" && t.speaker === "Tower" && t.status === "received"));
  if (!addressed) unresolved.unshift("No complete call for another aircraft identified.");
  if (plane.reject) unresolved.unshift("Rejected takeoff · Review the stop, runway occupancy and the next call.");
  else if (!plane.releaseAt) unresolved.unshift("Departure not completed.");
  return {
    trial, tower, events: [...events, stamp(plane, "Last sample")], unresolved,
    landmarks: [nav.bridge, nav.dam].flatMap(point => point ? [point] : []),
  };
}

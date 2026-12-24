// A continuing aircraft at Alder Bend. The parent alone owns the clock
// and decides whether another circuit is still offered on this visit.
import type { Airtime } from "../airtime";
import { checkAction, clearances } from "../clearances";
import { services } from "../fixtures/localLesson";
import { observeGround, startGround, type GroundWorld } from "../ground";
import type { Home } from "../homePhase/state";
import { receiver } from "../inboundPhase/radio";
import { moveTraffic, type Traffic } from "../inboundPhase/traffic";
import { scene } from "../inboundPhase/view";
import { ready } from "../outboundPhase/sortie";
import type { GroundStation } from "../parkedLesson";
import { atWest } from "../parking/stand";
import { change, observeRamp, type RampCommand, type RampEvent } from "../rampPhase";
import { openRamp, release, type World as RampWorld } from "../rampPhase/state";
import type { Model } from "../session";
import type { Weather } from "../weather";

export type Repetition = "pattern" | "home";
export type Bravo = Readonly<{ ramp: RampWorld; traffic: Traffic; route: Repetition }>;

// The taxi, sight and takeoff fixtures all use this same atmosphere.
// Refuse a change here instead of silently filling in a missing condition.
function supported(w: Weather["observation"] | GroundWorld["weather"]) {
  return w.runway === "27" && w.wind?.kind === "calm" && w.daylight === true && w.sky === "clear"
    && w.altimeterInHg === scene.observation.altimeterInHg && w.visibilitySm === scene.observation.visibilitySm;
}

// The only carrier which can straddle either exchange is the current
// broadcast. Keep the slot itself, including every word missed so far.
function settled(air: Airtime, ground: GroundWorld): air is GroundStation["air"] {
  const { atis, ground: reply, pilot } = ground.pending;
  if (reply || pilot || air.controller || ground.profile !== "ramp" || observeGround(ground).ended) return false;
  if (!atis) return air.pending.length === 0;
  const [slot] = air.pending;
  return air.pending.length === 1 && slot.transmission === atis && atis.source === "atis"
    && atis.channelKHz === services.atis.channelKHz && air.lastId.atis === atis.id
    && slot.broadcast && slot.start === atis.tick && slot.start <= air.tick && air.tick < slot.end;
}

function arrived(w: Home) {
  const { exit, traffic, radio: { route } } = w;
  if ((exit !== "D" && exit !== "E") || exit !== w.planned || traffic.exit === exit || !w.cleared27
    || w.phase !== "shutdown" || w.end || w.limitation || w.interruptedTaxi || w.leg
    || !atWest(w.aircraft.surface) || route.pending || route.held || route.disputedPosition
    || !route.issued || !route.heard || !route.readback || route.heard <= route.issued
    || route.readback <= route.heard || route.readback > w.aircraft.tick) return false;
  const movement = exit === "D" ? clearances.inDelta : clearances.inEcho;
  const active = route.ledger.filter(r => !r.retiredBy && r.instruction.scope === "movement");
  return active.length === 1 && active[0].acknowledged && active[0].next === movement.actions.length
    && movement.actions.every(action => checkAction(route.ledger, movement, action) === "used");
}

/** Read the last committed Home sample. No new clock, aircraft, broadcast,
 * arrival clearance or startup. The parent's one step will consume tick. */
export function beginTurnaround(w: Home, route: Repetition, tick: number): Bravo | string {
  const { radio, aircraft, traffic, sheet } = w;
  const { surface, systems, indications, trim } = aircraft;
  const { ground, air, tower, captions, notes, busy } = radio;
  if ((route !== "pattern" && route !== "home") || !arrived(w)) {
    return "Another departure needs a completed taxi to the West stand.";
  }
  if (!sheet || sheet.interrupted || sheet.marks.some(Boolean) || systems.engine.kind !== "running"
    || systems.controls.throttle !== 0 || w.brakeHeld || w.pending || w.requested) {
    return "Continue only before end checks, stopped at idle with controls released.";
  }
  if (!supported(aircraft.weather.observation) || !supported(ground.weather)) {
    return "The conditions are outside this departure exercise. Stay at the stand.";
  }
  if (aircraft.tick !== tick - 1 || air.tick !== aircraft.tick || indications.tick !== aircraft.tick
    || traffic.targets.tick !== aircraft.tick || tower.ended || tower.pending.pilot || tower.pending.tower
    || radio.queued || !settled(air, ground)) {
    return "The radio exchange or aircraft record is unsettled. Stay at the stand.";
  }

  // Journal order includes pilot calls from Center and Tower. Ground's
  // last prompt, stated code and progress belong to the previous visit.
  const serial = Math.max(ground.serial, ...Object.values(air.lastId));
  const station: GroundStation = {
    air, captions, notes, busy, brief: null,
    ground: {
      ...startGround("ramp"), tick: air.tick, turn: { sequence: radio.turn.sequence + 1 },
      journal: receiver(radio).ground.journal, copies: ground.copies, pending: ground.pending,
      weather: ground.weather, heard: ground.heard, serial, serialBase: serial,
      ledger: radio.route.ledger.filter(row => row.instruction.scope === "restriction"),
    },
  };
  const ramp = openRamp({
    cold: false, trial: "normal", handoff: null, preflight: null, station, instruments: indications,
    track: { tick: air.tick, aircraft: surface, leg: "park", passage: null },
    // The last assisted braking sweep is over. No pilot pedal is held.
    airplane: {
      systems, pending: {}, assist: null, look: 0,
      manual: { pitch: 0, roll: 0, rudder: 0, brake: 0, ptt: false, trim, parkingBrake: surface.parkingBrake },
    },
  });
  return { ramp, traffic, route };
}

export const changeTurnaround: Model<Bravo, RampCommand, RampEvent>["change"] = (w, action, tick, draw) => {
  const previous = tick - 1;
  if (w.ramp.track.tick !== previous || w.traffic.targets.tick !== previous
    || w.ramp.station.air.tick !== previous || w.ramp.instruments.tick !== previous) {
    const ramp = { ...w.ramp, limit: "Taxi observation interrupted. Review the last complete step." };
    return { world: { ...w, ramp }, suspend: true };
  }
  // The earlier arrival cannot schedule a withdrawal in this normal taxi.
  if (action.source === "model" && action.event !== "traffic") return { world: w };
  const result = change(w.ramp, action, tick, draw);
  if (result.world === w.ramp) return { ...result, world: w };
  const ramp = result.world;
  const traffic = action.source === "step" && ramp.track.tick === tick
    ? moveTraffic(w.traffic, tick, scene) : w.traffic;
  return { ...result, world: { ...w, ramp, traffic } };
};

export function releaseTurnaround(w: Bravo): Bravo {
  return { ...w, ramp: release(w.ramp) };
}

export function observeTurnaround(w: Bravo) {
  const seat = observeRamp(w.ramp);
  const { targets } = w.traffic;
  const picture = seat.picture?.tick === targets.tick ? { ...seat.picture, weather: scene } : null;
  return { ...seat, picture, targets };
}

export function reviewTurnaround(w: Bravo) {
  const { ramp, route } = w;
  return {
    route, ground: observeRamp(ramp), tick: ramp.track.tick, fuelL: ramp.airplane.systems.fuelL,
    attempts: ramp.station.ground.attempts, ready: readyAtBravo(w),
  };
}

// The hold is still the end of this clearance. Tower will have to issue
// a new instruction even when the same pilot has just flown this runway.
export function readyAtBravo({ ramp, traffic, route }: Bravo) {
  const { air, ground } = ramp.station;
  return (route === "pattern" || route === "home") && traffic.targets.tick === ramp.track.tick
    && !ramp.airplane.manual.brake && supported(ground.weather) && settled(air, ground) && ready(ramp)
    && !ground.ledger.some(r => !r.retiredBy && r.instruction.scope === "restriction" && r.instruction.actions.length);
}

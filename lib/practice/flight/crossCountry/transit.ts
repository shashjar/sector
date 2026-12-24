import { airborneStart } from "../arrivalPrep";
import { field } from "../fixtures/localLesson";
import type { HomeCommand } from "../homePhase";
import { follow } from "../inboundPhase/guide";
import { crossing, moveTraffic, type Traffic } from "../inboundPhase/traffic";
import { scene } from "../inboundPhase/view";
import type { OutboundSeat } from "../outboundPhase";
import { adjust, instruments, pilotControl, release, stepAirborne, type Plane } from "../outboundPhase/aircraft";
import { openBook } from "../outboundPhase/navigation";
import type { Destination } from "./navigation";
import { advanceRadio, atDesk, homeRadio, startRadio, transmit, type Radio } from "./radio";
import type { Trial } from "./weather";

export type Course = Readonly<{ tick: number; magnetic: number | null; reason: "selected" | "manual" | "level" }>;
export type Transit = Readonly<{
  plane: Plane;
  traffic: ReturnType<typeof crossing> | Traffic;
  radio: Radio;
  course: number | null;
  history: readonly Course[];
  notice: string | null;
  limitation: string | null;
}>;

export function startTransit(): Transit {
  const plane = airborneStart("cruise");
  const { tick } = plane.vehicle.sample;
  return {
    plane, radio: startRadio(tick), traffic: crossing(tick, tick),
    course: null, history: [], notice: null, limitation: null,
  };
}

export function beginReturn(plane: Plane, prior: Parameters<typeof homeRadio>[0], traffic: Traffic): Transit {
  return { plane, traffic, radio: homeRadio(prior), course: null, history: [], notice: null, limitation: null };
}

function stop(s: Transit, limitation: string): Transit {
  return { ...s, limitation, course: null, notice: null };
}

// Heading and altitude hold are supplied pilot inputs only. No route,
// destination, true position or checkpoint status enters the controller.
function steer(s: Transit, magnetic: number | null, tick: number, reason: Course["reason"]): Transit {
  if (s.course === magnetic) return s;
  if (s.history.length >= 64) return stop(s, "End of the heading assistance record.");
  if (magnetic !== null) {
    if (!Number.isFinite(magnetic) || magnetic < 0 || magnetic > 360) return s;
    if (s.plane.manual.pitch || s.plane.manual.roll || Object.keys(s.plane.pending).length) {
      return { ...s, notice: "Release the yoke and let the last setting settle before selecting assistance." };
    }
  }
  const plane = magnetic === null ? s.plane : { ...s.plane, leveling: false };
  return {
    ...s, plane, course: magnetic, history: [...s.history, { tick, magnetic, reason }],
    notice: reason === "manual" ? "Manual flight. Heading assistance off." : null,
  };
}

export function transitCommand(s: Transit, c: HomeCommand | { kind: "course"; magnetic: number | null }, tick: number, d: Destination): Transit {
  const { plane } = s;
  switch (c.kind) {
    case "control": case "handoff": {
      const changed = pilotControl(plane, c);
      if (!changed) return stop(s, "Unsupported control input. Review the last measured sample.");
      if (changed === plane) return { ...s, notice: "That control is unavailable in cruise." };
      const manual = c.kind === "control" && c.frame.actions.some(a => a.kind === "trim"
        || (a.kind === "hold" && (a.control === "pitch" || a.control === "roll"))
        || (a.kind === "set" && ["throttle", "trim"].includes(a.control)));
      const result = { ...s, plane: changed, notice: null };
      return manual ? steer(result, null, tick, "manual") : result;
    }
    case "course": return steer(s, c.magnetic, tick, "selected");
    case "wingsLevel":
      if (plane.manual.roll) return s;
      return steer({ ...s, plane: { ...plane, leveling: true } }, null, tick, "level");
    case "com": case "instrument":
      return { ...s, plane: adjust(plane, c.kind === "com" ? c : c.action) };
    case "copy": case "call": case "note": {
      const radio = transmit(s.radio, d, c, tick, plane.vehicle.sample.indications.stack.com);
      return radio === s.radio ? s : { ...s, radio, notice: null };
    }
    default: return s;
  }
}

export function releaseTransit(s: Transit): Transit {
  return { ...s, plane: release(s.plane) };
}

export function advanceTransit(s: Transit, tick: number, beganAt: number, trial: Trial, destination: Destination): Transit {
  const { vehicle } = s.plane;
  if (vehicle.mode !== "air") return stop(s, "Airborne sample unavailable.");
  const flight = vehicle.sample;
  let pilot = s.plane;
  if (s.course !== null) {
    const heading = (s.course + field.variationEastDeg) % 360;
    const { pitch, roll, throttle, trim } = follow(flight, heading, (3000 - field.elevationFtMsl) * .3048, 45, 0);
    pilot = { ...pilot, manual: { ...pilot.manual, pitch, roll, trim }, pending: { throttle } };
  }
  const next = stepAirborne(pilot, flight, false);
  const v = next.plane.vehicle;
  if (v.mode !== "air" || v.sample.tick !== tick) return stop(s, next.limit ?? "Flight outside this exercise.");
  const plane = s.course === null ? next.plane : {
    ...next.plane, manual: { ...next.plane.manual, pitch: 0, roll: 0 },
  };
  const traffic = "crossing" in s.traffic ? crossing(tick, beganAt) : moveTraffic(s.traffic, tick, flight.weather);
  const [x, y] = traffic.targets.shapes[1].positionM;
  const [east, north] = v.sample.air.positionM;
  const [vx, vy] = v.sample.air.groundMps;
  const radio = advanceRadio(s.radio, {
    age: tick - beganAt, tick, point: [east, north], com: v.sample.indications.stack.com, trial, destination,
    receding: x > east && (x - east) * (45 - vx) - (y - north) * vy > 0,
  });
  const state = { ...s, radio, plane, traffic };
  if (next.limit) return stop(state, next.limit);
  if (radio.calls.length >= 64 || tick - (radio.home?.beganAt ?? beganAt) >= 24000) {
    return stop(state, "End of the supplied cruise window.");
  }
  return state;
}

const notebook = openBook().book;
export function transitSeat(s: Transit, beganAt: number, d: Destination): OutboundSeat {
  const { plane, course, limitation, notice, traffic, radio } = s;
  const panel = instruments(plane);
  const { settings, picture, reading } = panel;
  const active = course !== null && plane.vehicle.mode === "air" ? plane.vehicle.sample.controls : null;
  const controls = active ? { ...settings.controls, pitch: active.pitch, roll: active.roll } : settings.controls;
  return {
    ...panel, settings: { ...settings, controls }, picture: picture && { ...picture, controls, weather: scene },
    ...atDesk(radio, d), com: reading.readings.com, targets: traffic.targets,
    notebook, beganAt: radio.home ? radio.home.beganAt + 1 : beganAt,
    notice, limitation, canTurn: false, turning: false, inFlight: true,
    motion: "air", leveling: plane.leveling, rollAt: null, releaseAt: null,
  };
}

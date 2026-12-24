// Fictional simulator assistance, not a flying technique. Commands only.
// Power, control response, position, bank, flap extension, fuel, electrical
// load and intersections all still come from Trainer A's normal 50 ms step.
import type { AirSample } from "../dynamics";
import { field } from "../fixtures/localLesson";
import type { Flight, Input, Pattern } from "../pattern";
import { stepMs } from "../session";
import type { InboundSeat } from "./types";

export type Mode = InboundSeat["arrival"]["guide"];
const rad = Math.PI / 180;
const dt = stepMs / 1000;
const limit = (x: number, n: number) => Math.max(-n, Math.min(n, x));
const { midpoint: [, south], altitudeFtMsl } = field.pattern;
const height = (altitudeFtMsl - field.elevationFtMsl) * .3048;
const [qx, qy] = field.landmarks.quarry;
export const quarryRange = ({ positionM: [x, y] }: AirSample) => Math.hypot(x - qx, y - qy);

// A turn at 32 m/s and 20° of bank travels about 287 m per radian.
// Allow additional space for rolling in/out. Enter final with room to
// intercept. Aim at the line, never assign a heading or an offset.
const radius = 310;
const baseTurn = 3400;
const flareAim = 663;
const slope = Math.tan(3 * rad);

function steer(s: AirSample, target: number) {
  const { courseTrueDeg, bankDeg, headingRateDegPerSec, loadFactor, airspeedMps, pathDeg } = s;
  const next = courseTrueDeg + dt * headingRateDegPerSec;
  let error = target - next;
  if (error > 180) error -= 360;
  if (error < -180) error += 360;
  const degrees = 9.81 * loadFactor * dt / (airspeedMps * Math.cos(pathDeg * rad)) / rad;
  // Course uses the previous bank. Near capture request just the bank
  // needed to remove the residual on the following step, then level.
  const bank = Math.abs(error) <= degrees * Math.sin(rad)
    ? Math.asin(error / degrees) / rad
    : Math.sign(error) * Math.min(20, Math.sqrt(1.55 * Math.abs(error) / (degrees * rad)));
  return limit((bank - bankDeg) / (20 * dt), 1);
}

// Support only the prepared calm lesson. Use the current airspeed, bank
// and actual moving flap surfaces, not the positions just requested.
export function follow(flight: Flight, target: number, z: number, speed: number, flapsDeg: Input["flapsDeg"],
  descent = 0, flare = false): Input {
  const { air, controls, systems } = flight;
  const v = air.airspeedMps;
  const q = (v / 45) ** 2;
  // A slow, dirty airplane cannot sustain the same climb as a clean one.
  // Initially trade power for airspeed and ease into a steeper path.
  const climb = Math.max(.3, .7 + (v - 32) * .65);
  const path = Math.min(climb, limit(descent + (z - air.positionM[2]) * .09, 4));
  const lift = Math.cos(path * rad) / Math.cos(air.bankDeg * rad);
  const extension = systems.flapsDeg / 20;
  const drag = .4 * q + .6 * lift ** 2 / q + .35 * extension;
  const drive = (drag + 9.81 * Math.sin(path * rad) + (speed - v) * .3) / 2;
  const throttle = flare ? .1 : Math.min(1, Math.max(0, drive));
  const pitchDeg = flare ? 9.43 : path + 8 * lift / q - 5 - 3 * extension;
  const delta = pitchDeg - 3 - 1.5 * (throttle - .5);
  const trim = limit(controls.trim + limit(delta / 6 - controls.trim, .12 * dt), 1);
  return { roll: steer(air, target), pitch: limit((delta - 6 * trim) / 9, 1), rudder: 0, trim, throttle, flapsDeg };
}

export type Climb = Readonly<{ course: number; height: number }>;
export function climbAim(air: AirSample): Climb {
  const { courseTrueDeg, positionM: [, y, z] } = air;
  // Do not turn a downwind decision back across the runway or command
  // a descent when the learner is already above the traffic pattern.
  const aligned = Math.abs(courseTrueDeg - 270) <= 3 && Math.abs(y) < 180;
  return { course: aligned ? 270 : courseTrueDeg, height: Math.max(height, z, Math.min(z + 90, 1280)) };
}

// Expose the very same thresholds used by the next control step. A
// selected leg can initially leave the preceding leg in command.
export function armed(p: Pattern, choice: Mode) {
  const [x, y, z] = p.flight.air.positionM;
  switch (choice) {
    case "crosswind": return x > -2000 || z < 150;
    case "downwind": return x < -1600 && y > south + 410;
    case "base": return x < baseTurn;
    case "final": return y < -radius && !p.route.final;
    case "flare": return z > 2.7;
    default: return false;
  }
}

export function guided(p: Pattern, choice: Exclude<Mode, "off">, passed: boolean, climb: Climb | null,
  entry?: "southbound"): Input {
  const f = p.flight;
  const s = f.air, [x, y, z] = s.positionM;
  const v = s.airspeedMps;
  const waiting = armed(p, choice);
  if (choice === "quarry") {
    const course = passed ? s.courseTrueDeg : (Math.atan2(qx - x, qy - y) / rad + 360) % 360;
    return follow(f, course, 460, 44, 0);
  }
  if (choice === "climb" || choice === "crosswind") {
    const cross = choice === "crosswind" && !waiting;
    const flap = z < 30 || v < 33 ? f.systems.controls.flapsDeg : v < 36 ? 10 : 0;
    const straight = choice === "climb" ? climb : null;
    return follow(f, straight?.course ?? (cross ? 180 : 270), straight?.height ?? height, 40, flap);
  }
  if (choice === "downwind" && waiting) {
    return follow(f, 180, height, 40, 0);
  }
  // Copper approaches its reporting point southbound. Allow more north
  // track on the initial intercept to leave room to level before midfield.
  const intercept = entry === "southbound" && choice === "join" ? 68 : 56;
  const east = 90 + limit(Math.atan((y - south) / 300) / rad, intercept);
  if (choice === "join" || choice === "downwind" || (choice === "base" && waiting)) {
    if (x < -900) return follow(f, east, height, 40, 0);
    if (x < 900) return follow(f, east, height, 35, v <= 41 ? 10 : 0);
    const distance = baseTurn - x + Math.PI * radius - south - 2 * radius + baseTurn - flareAim;
    const goal = Math.min(height, distance * slope);
    return follow(f, east, goal, 32, v <= 41 ? 20 : 0, goal < height ? -3 : 0);
  }
  if (choice === "base" || armed(p, "final")) {
    const distance = -y + Math.PI * radius / 2 - radius + x - radius - flareAim;
    return follow(f, 0, distance * slope, 32, 20, -3);
  }
  const west = Math.abs(y) < .01 ? 270 : 270 - limit(Math.atan(y / 180) / rad, 20);
  return follow(f, west, (x - flareAim) * slope, 32, 20, -3, choice === "flare" && !waiting);
}

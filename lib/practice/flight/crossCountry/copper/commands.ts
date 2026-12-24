import { declinedParkingSet } from "../../cockpit";
import type { HomeCommand } from "../../homePhase";
import { available } from "../../inboundPhase/geometry";
import { climbAim } from "../../inboundPhase/guide";
import type { Guide } from "../../inboundPhase/types";
import { adjust, pilotControl, release } from "../../outboundPhase/aircraft";
import { stamp } from "../../outboundPhase/sortie";
import { identify } from "../../pattern";
import { confirmed, request } from "./radio";
import { fix, stop, type Copper } from "./state";
import { select, shutdown } from "./surface";

export function choices(w: Copper): Guide[] {
  if (w.ended || w.climb || w.wheels) return [];
  const { pattern, guide } = w;
  const choices: Guide[] = available(pattern, guide, false).filter(id => id !== "crosswind" && id !== "downwind" && id !== "quarry");
  // Don't reveal a hidden checkpoint by changing controls at the fix.
  // Neither aid can report Mill, receive entry or confer authority.
  if (!pattern.route.downwind) {
    if (guide !== "quarry") choices.push("quarry");
    if (guide !== "join") choices.push("join");
  }
  return choices;
}

// Simulator aid envelope, not traffic-pattern entry criteria. The real
// flight can continue manually. Never steer toward the pattern on the
// strength of a tuned channel, a claimed position or an unconfirmed offer.
function canJoin(w: Copper) {
  const { positionM: [x, y, z], airspeedMps, bankDeg, courseTrueDeg } = w.pattern.flight.air;
  return w.millAt !== null && x >= -6300 && x <= -4850 && y >= -9000 && y <= -6750
    && z >= 400 && z <= 520 && airspeedMps >= 41 && airspeedMps <= 46 && Math.abs(bankDeg) <= 5
    && courseTrueDeg >= 150 && courseTrueDeg <= 210;
}

function hardware(w: Copper, c: Extract<HomeCommand, { kind: "control" }>, tick: number): Copper {
  const { plane, wheels } = w;
  const next = pilotControl(plane, c, { inboundFlaps: true });
  if (!next) return declinedParkingSet(c, wheels?.aircraft.surface.speedMps ?? null, tick)
    ? { ...w, notice: "Stop before setting the parking brake." } : stop(w, "Unsupported flight input.");
  if (next === plane) return { ...w, notice: "Unavailable in this exercise." };
  if (wheels) {
    const touched = new Set(wheels.touched);
    let brake = false, brakeHeld = wheels.brakeHeld;
    for (const action of c.frame.actions) {
      if (action.kind === "hold" && action.control === "brake") {
        brakeHeld = action.value > 0;
        brake ||= brakeHeld;
      } else if (action.kind === "neutral" || action.kind === "release" && action.control === "brake") brakeHeld = false;
      else if (wheels.sheet && action.kind === "set" && action.control !== "throttle") touched.add(action.control);
      else if (wheels.sheet && action.kind === "trim") touched.add("trim");
      else if (action.kind === "set" || action.kind === "trim" ||
        action.kind === "hold" && action.control !== "look" && action.control !== "transmit") {
        return { ...w, notice: "Unavailable during assisted ground movement." };
      }
    }
    const run = brake ? select(wheels, "brake") : wheels;
    return { ...w, plane: next, wheels: { ...run, brakeHeld, touched: [...touched] } };
  }
  const manual = c.frame.actions.some(a => a.kind === "trim" || a.kind === "set"
    || (a.kind === "hold" && (a.control === "pitch" || a.control === "roll")));
  return manual ? { ...w, plane: next, guide: "off", notice: "Manual flight." } : { ...w, plane: next };
}

export function commandCopper(w: Copper, c: HomeCommand, tick: number): Copper {
  if (w.ended || tick !== w.radio.air.tick + 1 || !c) return w;
  const { plane, pattern, wheels } = w;
  const record = (detail: string) => [...w.events, stamp(plane, detail)];
  switch (c.kind) {
    case "com": case "instrument": {
      const next = adjust(plane, c.kind === "com" ? c : c.action);
      return next === plane ? w : { ...w, plane: next };
    }
    case "control": return hardware(w, c, tick);
    case "call": case "copy": case "note": {
      const radio = request(w.radio, c, plane.vehicle.sample.indications.stack.com, fix(w));
      return radio === w.radio ? w : { ...w, radio, notice: null };
    }
    case "wingsLevel":
      return plane.manual.roll || plane.leveling || wheels || w.climb ? w :
        { ...w, plane: { ...plane, leveling: true }, guide: "off", assisted: true, events: record("Level wings") };
    case "guide": {
      if (!choices(w).includes(c.leg)) return w;
      if (c.leg === "join" && (w.radio.pilot || !confirmed(w.radio, "entry"))) {
        return { ...w, notice: "Check the Tower exchange before selecting the assisted join." };
      }
      if (c.leg === "join" && !canJoin(w)) {
        return { ...w, notice: "Outside the assisted join window. Check the flight path and contact Tower." };
      }
      if (plane.manual.roll || plane.manual.pitch) return { ...w, notice: "Release both yoke axes before selecting assistance." };
      return {
        ...w, plane: { ...plane, leveling: false }, guide: c.leg, assisted: w.assisted || c.leg !== "off", notice: null,
        events: record("Assist · " + (c.leg === "quarry" ? "Mill" : c.leg)),
      };
    }
    case "identify":
      if (wheels || w.climb || (c.runway !== "27" && c.runway !== "09" && c.runway !== null)) return w;
      return {
        ...w, pattern: identify(pattern, c.runway), identified: c.runway ?? "unsure", events: record("Runway · " + (c.runway ?? "Unsure")),
      };
    case "goAround":
      if (wheels || w.climb) return w;
      return {
        ...w, radio: { ...w.radio, grant: null }, plane: release(plane), climb: climbAim(pattern.flight.air),
        guide: "climb", assisted: true, notice: null, events: record("Go-around · Climb assistance"),
      };
    case "surface":
      if (!wheels || !["taxi", "park", "brake"].includes(c.action)) return w;
      return { ...w, wheels: select(wheels, c.action) };
    case "shutdown": {
      const change = wheels && shutdown(wheels, plane, c.action);
      return change ? { ...w, ...change } : w;
    }
    default: return w;
  }
}

export function releaseCopper(w: Copper): Copper {
  return { ...w, plane: release(w.plane), wheels: w.wheels?.brakeHeld ? { ...w.wheels, brakeHeld: false } : w.wheels };
}

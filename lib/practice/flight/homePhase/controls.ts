import { commandCockpit, declinedParkingSet, type CockpitCommand, type CockpitState } from "../cockpit";
import { request } from "../inboundPhase/radio";
import { changeInstruments } from "../indications";
import { noteVersions } from "../parkedLesson";
import { changeShutdown, moveSwitch, switches, type Switch } from "../parking/shutdown";
import { motion, stop, type Home } from "./state";
import type { HomeCommand } from "./types";

function inputs(w: Home): CockpitState {
  const { aircraft, pending } = w;
  return {
    systems: aircraft.systems, pending: pending?.settings ?? {}, assist: null, look: w.look,
    manual: {
      pitch: 0, roll: 0, rudder: 0, brake: w.brakeHeld ? 1 : 0, ptt: false, trim: pending?.trim ?? aircraft.trim,
      parkingBrake: pending?.parkingBrake ?? aircraft.surface.parkingBrake,
    },
  };
}

// Collect latches now. The single hardware update belongs to the clock,
// including when two changes to the same switch share a tick.
function latch(w: Home, after: CockpitState, changed: Switch[]): Home {
  return {
    ...w, notice: null, look: after.look,
    pending: {
      settings: after.pending, trim: after.manual.trim, parkingBrake: after.manual.parkingBrake,
      touched: [...new Set([...(w.pending?.touched ?? []), ...changed])],
    },
  };
}

function hardware(w: Home, c: Extract<CockpitCommand, { kind: "control" }>, tick: number): Home {
  const speed = w.aircraft.surface.speedMps;
  const parkingDecline = declinedParkingSet(c, speed, tick);
  if (parkingDecline) return { ...w, parkingDecline };
  const before = inputs(w);
  const after = commandCockpit(before, c, speed);
  if (!after) return stop(w, "unsupported", "Unsupported control input.");
  const touched: Switch[] = [];
  let stopping = false;
  for (const action of c.frame.actions) {
    if (action.kind === "hold" && action.control === "brake") stopping ||= action.value > 0;
    else if (w.sheet && action.kind === "trim") {
      if (before.manual.trim !== after.manual.trim) touched.push("trim");
    } else if (w.sheet && action.kind === "set" && action.control !== "throttle") {
      const key = action.control;
      const value = key === "trim" || key === "parkingBrake" ? before.manual[key]
        : before.pending[key] ?? before.systems.controls[key];
      if (value !== action.value) touched.push(key);
    } else if (action.kind === "hold" && action.control !== "look" || action.kind === "trim" || action.kind === "set") {
      return { ...w, notice: "Unavailable during this assisted exercise." };
    }
  }
  const next = touched.length ? latch(w, after, touched) : { ...w, look: after.look, brakeHeld: after.manual.brake > 0 };
  return stopping ? motion(next, "brake") : next;
}

function toggle(w: Home, id: Switch): Home {
  if (!Object.hasOwn(switches, id)) return w;
  const current = inputs(w);
  const settings = { ...current.systems.controls, ...current.pending };
  const { manual } = current;
  if ((id === "trim" && manual.trim === 0) || (id === "flapsDeg" && settings.flapsDeg === 0)) return w;
  return latch(w, {
    ...current, pending: { ...current.pending, ...moveSwitch(settings, id) },
    manual: id === "parkingBrake" ? { ...manual, parkingBrake: !manual.parkingBrake }
      : id === "trim" ? { ...manual, trim: 0 } : manual,
  }, [id]);
}

export function command(w: Home, c: HomeCommand, tick: number): Home {
  const { aircraft, sheet, radio } = w;
  switch (c.kind) {
    case "call": case "note": case "copy": {
      const next = request(radio, c, tick, aircraft.indications.stack.com);
      return next === radio ? w : { ...w, notice: null, radio: { ...next, route: radio.route } };
    }
    case "com": case "instrument": {
      const indications = changeInstruments(aircraft.indications, c.kind === "com" ? c : c.action);
      return indications === aircraft.indications ? w : { ...w, aircraft: { ...aircraft, indications } };
    }
    case "control": return hardware(w, c, tick);
    case "shutdown": {
      if (!sheet) return w;
      const a = c.action;
      if (a.kind === "switch") return toggle(w, a.control);
      if (a.kind !== "aside" && a.kind !== "resume" && a.kind !== "check") return w;
      const result = changeShutdown({ sheet, aircraft }, a);
      return result.sheet === sheet ? w : { ...w, sheet: result.sheet };
    }
    case "taxiBrief": {
      if (w.phase !== "stopped" || (c.exit !== "D" && c.exit !== "E") || (c.via !== "A" && c.via !== "F")) return w;
      if (w.briefs.length >= noteVersions) return { ...w, notice: "The taxi brief is full." };
      return { ...w, notice: null, briefs: [...w.briefs, { tick, exit: c.exit, via: c.via }] };
    }
    case "surface":
      if (c.action === "brake" || c.action === "taxi" || c.action === "park") return motion(w, c.action);
      return w;
    default: return w;
  }
}

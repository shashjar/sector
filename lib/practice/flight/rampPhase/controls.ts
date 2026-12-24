import { changeChecklist } from "../checklists";
import { commandCockpit, declinedParkingSet, type CockpitCommand } from "../cockpit";
import { changeInstruments } from "../indications";
import {
  beginRunup, directions, recordRunup, reviewRunup, stops, type Changed,
} from "../runup";
import type { Command as RunupCommand } from "../runup/bench";
import { stepMs } from "../session";
import { lastHeard, recordBrief } from "./brief";
import { canIssueG3, canRunup, canTurn, canWait, readyStudy, sample, type World } from "./state";
import type { RampCommand } from "./types";

// Track hidden away-and-back changes as well as the final control position.
// A smooth return of the throttle toward idle preserves the earlier reading.
function control(w: World, c: CockpitCommand): World {
  const old = w.airplane;
  const next = commandCockpit(old, c, w.track.aircraft.speedMps);
  if (!next) {
    const parkingDecline = declinedParkingSet(c, w.track.aircraft.speedMps, w.track.tick + 1);
    return parkingDecline ? { ...w, parkingDecline }
      : { ...w, limit: "Control input unavailable. Review the last measured position." };
  }
  if (next === old) return w;
  let { turning, avionicsChanged, pulse } = w;
  const changed = new Set<Changed>(w.changed);
  if (c.kind === "handoff") {
    turning = false;
    changed.add("controls");
  } else for (const a of c.frame.actions) {
    if (a.kind === "hold" && a.control === pulse) pulse = undefined;
    if (a.kind === "neutral" || ("control" in a && a.control === "rudder")) turning = false;
    if (a.kind === "trim") changed.add("configuration");
    if (a.kind !== "set") continue;
    const key = a.control;
    const prior = key === "parkingBrake" || key === "trim" ? old.manual[key]
      : old.pending[key] ?? old.systems.controls[key];
    if (prior === a.value) continue;
    if (key === "avionics") avionicsChanged = true;
    if (a.control === "throttle") {
      if (a.value > Number(prior)) changed.add("power");
    } else changed.add(key === "parkingBrake" ? "brake" : "configuration");
  }
  return { ...w, airplane: next, turning, changed: [...changed], avionicsChanged, pulse };
}

function runup(w: World, action: RunupCommand): World {
  if (!w.runup || w.runupReview) return w;
  if (action.kind === "record" || action.kind === "defer") {
    if (w.changed && action.kind === "record") return w;
    const drill = recordRunup(w.runup, action);
    return drill === w.runup ? w : { ...w, runup: drill };
  }
  if (action.kind === "move") {
    const { manual, assist } = w.airplane;
    if (w.pulse || assist || manual.pitch || manual.roll || manual.rudder || !manual.parkingBrake
      || w.track.aircraft.speedMps || w.airplane.systems.controls.throttle || !stops.includes(action.stop)) return w;
    const [axis, value] = directions[action.stop];
    const next = control(w, { kind: "control", frame: { source: "activation", actions: [{ kind: "hold", control: axis, value }] } });
    return { ...next, pulse: axis };
  }
  const frame = action.kind === "throttle"
    ? { kind: "set", control: "throttle", value: action.value } as const
    : { kind: "set", control: action.kind, value: action.value } as const;
  return control(w, { kind: "control", frame: { source: "activation", actions: [frame] } });
}

export function pilot(w: World, c: RampCommand, tick: number): World {
  switch (c.kind) {
    case "control": case "handoff": return control(w, c);
    case "turn":
      if (c.active === false && w.turning) return { ...w, turning: false };
      return c.active === true && canTurn(w) ? { ...w, turning: true } : w;
    case "com": case "instrument": {
      const instruments = changeInstruments(w.instruments, c.kind === "com" ? c : c.action);
      return instruments === w.instruments ? w : { ...w, instruments };
    }
    case "readyStudy": return readyStudy(w);
    case "checklist": {
      if (!w.cold || !w.checklist || (w.changed && c.action.kind === "check")) return w;
      // The editor holds its draft while the clock is paused. A rejected
      // edit must never reveal or set aside an older answer in its place.
      if (c.draft && (c.draft.kind !== "edit" || typeof c.draft.text !== "string")) return w;
      const current = c.draft ? changeChecklist(w.checklist, c.draft) : w.checklist;
      if (c.draft && current === w.checklist) return w;
      const checklist = changeChecklist(current, c.action);
      return checklist === w.checklist ? w : { ...w, checklist };
    }
    case "sketch": {
      if (w.cold || w.station.ground.turn !== c.turn || w.briefs.length >= 32) return w;
      const cue = lastHeard(w.station.ground);
      const brief = cue && recordBrief(cue.revision, tick, c.attempt);
      return brief ? { ...w, briefs: [...w.briefs, brief] } : w;
    }
    case "wait": return canWait(w) ? { ...w, wait: { until: tick + 3000 / stepMs, eligible: canIssueG3(w) } } : w;
    case "beginRunup": return !w.changed && canRunup(w) ? { ...w, runup: beginRunup(sample(w)) } : w;
    case "runup": return runup(w, c.action);
    case "decision": {
      if (!w.runup || w.runupReview || w.changed || !["continue", "discontinue"].includes(c.decision)) return w;
      const runupReview = reviewRunup(w.runup, c.decision);
      const limit = c.decision === "discontinue" ? "Run-up discontinued. Review the measurements."
        : runupReview.incomplete ? "Run-up observations unresolved. Review the measurements." : null;
      return { ...w, runupReview, limit };
    }
    // Station commands are applied through the same radio as the desk.
    // Its terminal brief has no role in an actual moving lesson.
    default: return w;
  }
}

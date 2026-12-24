import { mhz } from "../../avionics";
import type { Caption } from "../airtime";
import type { groundWords } from "../ground";
import type { Movement } from "../ground-route";
import type { ParkedSeat } from "../parkedLesson";
import type { SurfaceState } from "../surface";
import { ordered, type Stopped } from "./contact";
import { detach, stampTime, type Cue, type Finding, type Position } from ".";

type Event = Pick<Movement, "kind" | "place"> & Position;
type Station = Pick<ParkedSeat, "ground" | "captions" | "notes">;
type GroundSeat = Station | (Station & {
  surface: SurfaceState; events: readonly Event[]; omittedEvents: number;
});
const movement: Record<Event["kind"], string> = {
  reached: "Reached route point", crossing: "Crossing began", "tail-clear": "Tail cleared the boundary",
  hold: "Stopped short", stopped: "Stopped", deviation: "Route deviation", contact: "Boundary contact",
  incursion: "Simulated incursion", uncertain: "Unresolved movement",
};

export function received({ tick, text, channelKHz, notice }: Caption): Cue {
  return { tick, channelKHz, kind: notice ? text ? "fragment" : "gap" : "report", text: text || notice || "" };
}

// Adapter for a stopped Busy channel or ramp attempt. Only the journal
// supplies pilot text. Only the receiver supplies words from the radio.
// No attempt to reconstruct partial calls or infer controls from a path.
export function groundReview(stopped: Stopped<GroundSeat>, script: typeof groundWords) {
  if (!ordered(stopped)) return null;
  const { history, seat, attemptNumber, truncated, tick: end } = stopped;
  const cues: Cue[] = [];
  const findings: Finding[] = [];
  const path: Position[] = [];
  for (const line of seat.ground.journal) {
    if (line.source !== "pilot") continue;
    const { tick, text, channelKHz } = line;
    cues.push({ tick, text, channelKHz, kind: "words" });
    // The original text survives a retune. Only a matching completion
    // record tells us whether it actually went out intact on this channel.
    const receipt = history.find(e => e.tick >= tick && e.source === "radio" && e.entity === "pilot"
      && e.data?.id === line.id && e.data.channelKHz === channelKHz);
    const result = receipt?.kind === "received" ? "Complete on this frequency."
      : receipt?.kind === "partial" ? "Interrupted. Only part of the call arrived."
      : receipt?.kind === "blocked" ? "Blocked. No complete words arrived."
      : receipt?.kind === "missed" ? "Missed. No reception recorded."
      : "No matching delivery record. Reception unknown.";
    findings.push({
      tick: receipt?.tick ?? end, ordinal: receipt?.ordinal, kind: "receipt",
      text: `Call from ${stampTime(tick)} on ${mhz(channelKHz)} · ${result}`,
    });
  }
  for (const { tick, text } of seat.notes) cues.push({ tick, text, kind: "note" });
  for (const message of seat.captions) cues.push(received(message));
  for (const { source, kind, tick, ordinal, entity, data } of history) {
    const revision = data?.revision;
    if (source === "controller" && entity === "own" && kind === "issue"
      && (revision === "G1" || revision === "G2" || revision === "G3" || revision === "charlieStop")) {
      findings.push({ tick, ordinal, kind: "instruction",
        revision: revision === "charlieStop" ? "Charlie amendment" : revision, text: script[revision] });
    }
    if (source === "pilot" && kind === "control") {
      const value = data?.value;
      const action = data?.input ?? "Input";
      cues.push({ tick, ordinal, kind: "action", text:
        `${action} · ${entity}${value == null ? "" : " · " + value}` });
    }
    if (source === "pilot" && kind === "turn" && typeof data?.active === "boolean") {
      cues.push({ tick, ordinal, kind: "help", text: data.active ? "Turn assist requested." : "Turn assist released." });
    }
    if (source === "pilot" && kind === "handoff") {
      cues.push({ tick, ordinal, kind: "help", text: "Yoke handoff recorded." });
    }
  }

  const moving = "events" in seat;
  if (moving) {
    for (const { tick, eastM, northM, speedMps, kind } of seat.events) {
      const last = path.at(-1);
      if (last?.tick !== tick) path.push({ tick, eastM, northM, speedMps });
      else if (last.eastM !== eastM || last.northM !== northM || last.speedMps !== speedMps) return null;
      findings.push({ tick, kind: "outcome", text: `${movement[kind]} · East ${eastM.toFixed(1)} m, north ${northM.toFixed(1)} m.` });
    }
    const { eastM, northM, speedMps } = seat.surface;
    const last = path.at(-1);
    if (last?.tick !== end) path.push({ tick: end, eastM, northM, speedMps });
    else if (last.eastM !== eastM || last.northM !== northM || last.speedMps !== speedMps) return null;
    cues.push({ tick: end, kind: "indication", text: `Final groundspeed · ${speedMps.toFixed(2)} m/s.` });
  }
  if (!cues.length) cues.push({ tick: end, kind: "gap", text: "No pilot or receiver entry recorded." });
  const byTime = (a: Cue | Finding, b: Cue | Finding) => a.tick - b.tick;
  cues.sort(byTime);
  findings.sort(byTime);
  return detach({
    scenario: "alder-bend-1", run: history[0]?.run ?? "No journal", attempt: attemptNumber, end,
    focus: cues.findLast(c => c.kind === "words")?.tick ?? cues.at(-1)!.tick,
    omitted: truncated, omittedMovement: moving ? seat.omittedEvents : 0,
    title: moving ? "Taxi" : "Busy channel",
    assistance: moving ? "Only recorded control requests are available. Grouped inputs retain the first action only."
      : "Radio exercise only. No movement modeled.",
    scope: "Words show what you submitted. Reception cannot establish agreement. No continuous panel or path recording. Same-time cues without an event number have no finer ordering.",
    source: "Alder Bend · Ground script and receiver journal, revision 1. An issued instruction can be unheard.",
    question: "Which words would I want repeated before I chose my next action?",
    cues, findings, path,
  });
}

import type { ContactSeat } from "../firstContact";
import type { JournalEntry } from "../session";
import { detach, type Cue, type Finding } from ".";

// Structural subset of FlightReview. Never take a command sink, a checkpoint
// or an abort signal into review. A retry can include a prefix from its parent.
export type Stopped<S> = Readonly<{
  seat: S; tick: number; attemptNumber: number;
  history: readonly JournalEntry[]; truncated: number;
}>;

export function ordered({ history, tick, attemptNumber }: Stopped<unknown>) {
  return history.every((entry, i) => {
    const prior = history[i - 1];
    return entry.run === history[0].run && Number.isSafeInteger(entry.branch)
      && entry.branch >= 0 && entry.branch < attemptNumber && Number.isSafeInteger(entry.ordinal)
      && entry.ordinal > 0 && Number.isSafeInteger(entry.tick) && entry.tick >= 0 && entry.tick <= tick
      && (!prior || (prior.branch <= entry.branch && (prior.tick < entry.tick
        || prior.tick === entry.tick && prior.ordinal < entry.ordinal)));
  });
}

function comparison({ outcome, attempt }: ContactSeat["attempts"][number]) {
  switch (outcome) {
    case "matched": return "The readback now matches this script. No crossing was used.";
    case "repair": {
      const hold = attempt.fields.find(f => f.field === "holdShort");
      if (hold?.status === "missing") return "The hold short instruction is missing from this readback.";
      if (hold?.status === "conflicting") return "The hold short instruction conflicts with this readback.";
      return "Ground needed a repair. Compare the action, place and runway in the two calls.";
    }
    case "withheld": case "clarify": case "other": return "Wording unresolved. The comparison cannot establish understanding.";
    case "repeat": return "A request to repeat leaves the readback open.";
    case "unable": return "The pilot reported unable. No agreement is implied.";
    case "standby": return "The pilot deferred the readback.";
  }
}

export function contactReview(stopped: Stopped<ContactSeat>) {
  if (!ordered(stopped)) return null;
  const { seat, history, truncated, tick, attemptNumber } = stopped;
  const { channelKHz } = seat;
  const cues: Cue[] = [];
  const findings: Finding[] = [];
  for (const message of seat.journal) {
    const { source, tick, turn, text } = message;
    const pilot = source === "pilot";
    const entry = history.find(e => e.tick === tick && e.data?.turn === turn
      && e.source === (pilot ? "pilot" : "radio") && e.kind === (pilot ? "call" : "received"));
    cues.push({ tick, ordinal: entry?.ordinal, channelKHz, text, kind: pilot ? "words" : "report" });
    const issue = !pilot && history.find(e => e.tick === tick && e.source === "controller"
      && e.kind === "issue" && e.data?.turn === turn && e.data.revision === "G1");
    // Only this particular parked script has identical issue and receipt ticks.
    if (issue && entry && issue.ordinal < entry.ordinal && entry.data?.kind === "instruction") {
      findings.push({ tick, ordinal: issue.ordinal, kind: "instruction", revision: "G1", text });
    }
    const reply = pilot && seat.attempts.find(a => a.tick === tick && a.turn === turn);
    if (reply && reply.attempt.call.text === text) {
      findings.push({ tick, kind: "comparison", text: comparison(reply) });
    }
  }
  if (seat.notice) cues.push({ tick, kind: "indication", text: seat.notice });
  if (seat.pending) cues.push({ tick, kind: "gap", text: "Review began before the reply. No later words were captured." });
  if (!cues.length) cues.push({ tick, kind: "gap", text: "No call was captured in this attempt." });
  findings.push({ tick, kind: "outcome", text: "Parked throughout. This exercise models no movement or steering." });
  const focus = seat.attempts[0]?.tick ?? cues.find(c => c.kind === "words")?.tick ?? cues[0].tick;
  return detach({
    scenario: "alder-bend-1", run: history[0]?.run ?? "No journal", attempt: attemptNumber,
    title: seat.pending ? "Cut short" : "West ramp", focus, end: tick, omitted: truncated, omittedMovement: 0,
    assistance: "Fixed radio and parking brake. No coaching recorded.",
    scope: "COM 1 · Ground 121.700 MHz · 0 m/s. Typed turns, no speech or taxi timing.",
    source: "Alder Bend · West ramp script, revision 1. The comparison covers only the scripted wording and turns.",
    question: "What would help me keep a runway crossing and a later hold separate in my readback?",
    cues, findings, path: [],
  });
}

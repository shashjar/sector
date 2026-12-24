import { mhz } from "../../avionics";
import { readClearance } from "../clearances";
import { routeCom } from "../com";
import { groundWords } from "../ground";
import type { startParked, ParkedSeat } from "../parkedLesson";
import type { Stopped } from "../review/contact";
import { groundReview } from "../review/ground";
import { assistance, type Attempt } from "./controller";

// Identify the first quiet publication after the original readback. The
// schedule is private. Neither the selector nor the context names the change.
export function westDecision(s: ReturnType<typeof startParked>) {
  const { world: w, pending, tick } = s;
  if (pending.length !== 2 || !w || s.model?.content !== "busy" || w.air.tick !== tick
    || w.ground.position !== "park" || w.ground.pending.pilot) return null;
  const change = pending.find(e => e.event === "amend" && e.phase === "withdraw");
  const traffic = pending.find(e => e.event === "traffic" && e.phase === "normal");
  if (!change || !traffic || traffic.tick <= tick || change.tick <= traffic.tick) return null;
  const row = readClearance(w.ground.ledger);
  if (row.status !== "received" || row.instruction.revision !== "G1" || !row.acknowledged
    || !s.history.some(e => e.entity === "pilot" && e.source === "radio" && e.kind === "received")) return null;
  const { receive, transmit } = routeCom(w.com);
  const tx = transmit ? `MIC\u00a0${transmit.com} · ${mhz(transmit.channelKHz)}` : "Radio off";
  const rx = receive.length ? "Listening on " + receive.map(p => mhz(p.channelKHz)).join(" + ") + "\u00a0MHz" : "No audio path";
  return { label: "After your taxi readback", context: `West ramp · ${tx} · ${rx}` };
}

// Called only after the learner opens the stopped review. Never materialize
// controller evidence in the live choice, paused orientation or pilot view.
export function retryTraces(current: Stopped<ParkedSeat>, previous: readonly Attempt<ParkedSeat>[]) {
  const first = previous[0]?.checkpoint ?? null;
  const earlier = previous.toReversed();
  return [current, ...earlier].map((s, i) => {
    const trace = groundReview(s, groundWords);
    if (!trace || !first) return trace;
    const origin = i === 0 ? assistance(first) : earlier[i - 1].assistance;
    // If the last submission was inherited, orient to a later pilot cue
    // when available. Never seek to the private issue time.
    const focus = trace.focus <= first.tick ? trace.times.at(-1)! : trace.focus;
    return Object.freeze({ ...trace, focus, title: "Attempt " + s.attemptNumber, assistance: origin + " " + trace.assistance });
  });
}

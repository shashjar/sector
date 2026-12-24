import { services } from "@/lib/practice/flight/fixtures/localLesson";
import type { RampSeat } from "@/lib/practice/flight/rampPhase";

// Do not consult a controller's ledger. A missed transmission provides
// no cue at all. A fragment needn't belong to us and conveys no clearance.
// Keep the uncertainty through unrelated calls until a full route arrives.
export function interruptedSince({ captions, cue }: Pick<RampSeat, "captions" | "cue">) {
  if (!cue) return;
  return captions.findLast(c => c.channelKHz === services.ground.channelKHz
    && c.tick > cue.tick && c.notice !== null);
}

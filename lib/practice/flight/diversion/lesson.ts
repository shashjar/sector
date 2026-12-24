import type { Scenario } from "../../scenarios";
import { groundWeather } from "../ground";
import { stepMs } from "../session";
import { prepareWeather } from "../weather";

// Same two-branch format as the parked scenario examples. The live flight
// supplies the observations and actual outcome, never a predicted arrival.
export const exercise = {
  title: "Changing plan",
  briefing: "Fly west to rehearse the climb. Alder Bend is the only modeled destination. Conditions can change. Recheck ATIS and decide how much time to leave for the return.",
  event: "Monitor ATIS on 124.600. Any new report has to reach your radio.",
  decision: "What would make you drop the climb or stop the rehearsal?",
  branches: [
    {
      choice: "Return early",
      outcome: "Leave the airwork unfinished and reassess on the way in.",
      followUp: "What did you give up, and what margin did you keep?",
    },
    {
      choice: "Continue the exercise",
      outcome: "Keep practicing, with less time to respond to a change.",
      followUp: "Where would you check again before committing?",
    },
  ],
} satisfies Scenario;

const startUtcSec = 18 * 3600;
const second = 1000 / stepMs;
const minute = second * 60;

export function utc(tick: number) {
  const elapsed = startUtcSec / 60 + Math.floor(tick / minute);
  return String(Math.floor(elapsed / 60) % 24).padStart(2, "0")
    + String(elapsed % 60).padStart(2, "0") + "Z";
}

// An authored event relative to actual liftoff. A long taxi must not
// silently consume this decision. One clock thereafter, including retries.
export function schedule(releaseAt: number) {
  const issuedAt = releaseAt + 180 * second;
  const closesAt = Math.ceil((releaseAt + 1170 * second) / minute) * minute;
  const conditions = groundWeather.observation;
  const notice = "Runway 27 closes at " + utc(closesAt) + ". Birds near river.";
  const result = prepareWeather({ startUtcSec, issues: [
    { tick: 0, conditions },
    { tick: issuedAt, conditions: { ...conditions, revision: 2, notice } },
  ] });
  if (!result.ok) throw new Error("Invalid scheduled closure");
  return { releaseAt, closesAt, update: result.timeline[1] };
}

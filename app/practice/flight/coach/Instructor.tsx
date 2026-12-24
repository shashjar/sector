import type { Choice, CoachSeat } from "@/lib/practice/flight/coach";
import { key } from "../../avionics/styles";

const label: Record<Choice, string> = {
  guided: "Guided", independent: "Independent", defer: "Later", unable: "Unable to respond",
  return: "Revisit", decline: "No hint", hint: "Show hint", example: "Compare example",
};
const aside = {
  decline: "Hint declined", defer: "Question deferred", unable: "Response left open",
};

export type InstructorProps = Readonly<{
  coach: CoachSeat;
  request: (ticket: CoachSeat["ticket"], choice: Choice) => void;
}>;

// Keep this beside the host's current ownership, pause and stop controls.
// The instructor has no access to the aircraft, editor, timer or transmitter.
export function Instructor({ coach, request }: InstructorProps) {
  const { stage, ticket, mode, allowed, cue, quiet } = coach;
  const title = stage === "hint" ? "Hint" : stage === "example" ? "Example · Text only" : "Question";
  return (
    <section aria-label="Instructor" className="min-w-0 border-t border-border pt-3 sm:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-text-dim">Instructor</h2>
        {quiet ? <span className="text-sm text-text-dim">Quiet</span> : (
          <div role="group" aria-label="Coaching" className="flex flex-wrap gap-1">
            {(["independent", "guided"] as const).map(choice => <button key={choice}
              aria-pressed={mode === choice} className={key} onClick={() => request(ticket, choice)}>{label[choice]}</button>)}
          </div>
        )}
      </div>
      {!quiet && mode === "guided" && coach.aside && <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">{aside[coach.aside]}</p>
        <button className={key} onClick={() => request(ticket, "return")}>Revisit</button>
      </div>}
      {cue && <div className="mt-2 space-y-2">
        <div role="status" className="space-y-1 border-l-2 border-[#8bd5de] pl-3">
          <p className="text-xs font-medium text-[#a8f4fb]">{title}</p>
          <p className="text-base leading-relaxed">{cue}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {allowed.filter(c => c !== "guided" && c !== "independent").map(c =>
            <button key={c} className={key} onClick={() => request(ticket, c)}>{label[c]}</button>)}
        </div>
      </div>}
    </section>
  );
}

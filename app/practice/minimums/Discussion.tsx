import { useState } from "react";
import { measures, type ComparisonRow } from "@/lib/practice/minimums";
import { ComparisonGrid } from "./ComparisonGrid";

const prompts = {
  delay: { title: "Delay", question: "What would make you wait? Which new information would you need before reassessing?" },
  change: { title: "Change the lesson", question: "What could you practice differently? What would you and your instructor need to recheck?" },
  ground: { title: "Stay on the ground", question: "What would make you call off the flight? Which learning goal could you still work on?" },
};

type Prompt = keyof typeof prompts;
export type Answers = Partial<Record<Prompt, { text: string; inputs: string }>>;

export function ComparisonNotes({ rows }: { rows: ComparisonRow[] }) {
  const issues = [
    { kind: "outside", label: "Outside a limit" },
    { kind: "at", label: "Exactly at a limit" },
    { kind: "unresolved", label: "Unresolved comparisons" },
  ].map((issue) => ({
    ...issue,
    names: rows.flatMap((row) => {
      const mine = row.personal.result.kind === issue.kind;
      const theirs = row.instructor.result.kind === issue.kind;
      if (!mine && !theirs) return [];
      const side = mine === theirs ? "" : mine ? " (mine)" : " (instructor)";
      return [measures[row.key].label.toLowerCase() + side];
    }),
  })).filter(({ names }) => names.length);

  return (
    <section aria-label="Points to review" className="grid gap-2 text-sm leading-relaxed">
      {issues.map(({ kind, label, names }) => (
        <p key={kind}><span className={kind === "unresolved" ? "font-medium" : "font-medium text-accent-bright"}>{label}</span> · {names.join(", ")}</p>
      ))}
      <p className="text-xs leading-relaxed text-text-dim">
        Even with margin on every row, consider other hazards and how they combine. This exercise cannot establish flight safety or legal eligibility.
      </p>
    </section>
  );
}

export function Discussion({ rows, answers, change, inputs, pressure }: {
  rows: ComparisonRow[];
  answers: Answers;
  change: (answers: Answers) => void;
  inputs: string;
  pressure: string;
}) {
  const [review, setReview] = useState(false);
  return (
    <div className="grid min-w-0 gap-4">
      <details className="min-w-0">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-[#92e6eb]">Review scenario and limits</summary>
        <ComparisonGrid rows={rows} />
      </details>
      <section className="rounded-xl border border-border-strong bg-surface p-4 sm:p-5">
        <h2 className="text-xl font-medium tracking-tight text-[#edf3f8]">What else could change your decision?</h2>
        <p className="mt-2 text-sm text-text-dim">Use these questions based on the FAA PAVE checklist. Keep personal health details private.</p>
        <dl className="mt-4 grid gap-3 text-sm leading-relaxed">
          {[
            ["Pilot", "How current and proficient do you feel? Consider illness, medication, stress, alcohol, fatigue and emotion (IMSAFE)."],
            ["Aircraft", "What aircraft limitations, performance margins, equipment or discrepancies need checking?"],
            ["Environment", "What could change along the route? Consider terrain, airspace, runway conditions and weather trends."],
            ["External pressures", "What might push you to continue? " + pressure],
          ].map(([name, question]) => (
            <div key={name} className="sm:grid sm:grid-cols-[9rem_1fr] sm:gap-3">
              <dt className="font-medium text-[#92e6eb]">{name}</dt>
              <dd>{question}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="grid gap-5 rounded-xl border border-border-strong bg-surface p-4 sm:p-5">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-[#edf3f8]">Brief three alternatives</h2>
          <p className="mt-1 text-sm text-text-dim">Say each answer aloud or type a note for this scenario. Sector keeps notes only on this page.</p>
        </div>
        {(Object.keys(prompts) as Prompt[]).map((key) => {
          const prompt = prompts[key];
          const prior = answers[key];
          const stale = prior?.text.trim() && prior.inputs !== inputs;
          return (
            <div key={key}>
              <label htmlFor={key} className="text-sm font-medium text-accent-bright">{prompt.title}</label>
              <p id={key + "-question"} className="mt-1 text-sm leading-relaxed">{prompt.question}</p>
              {stale && <p id={key + "-stale"} className="mt-1 text-xs text-accent-bright">Values changed since you wrote this. Revisit your answer.</p>}
              <textarea id={key} aria-describedby={key + "-question" + (stale ? " " + key + "-stale" : "")} rows={2} maxLength={1000} autoComplete="off"
                placeholder="Your discussion notes (optional)" value={prior?.text ?? ""}
                onChange={(event) => change({ ...answers, [key]: { text: event.target.value, inputs } })}
                className="mt-2 block w-full resize-y rounded-lg border border-border-strong bg-bg px-3 py-2 text-base placeholder:text-text-faint sm:text-sm" />
            </div>
          );
        })}
        <div>
          <button className="min-h-11 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2"
            aria-expanded={review} onClick={() => setReview(!review)}>
            {review ? "Hide discussion guide" : "Show discussion guide"}
          </button>
          {review && (
            <ul className="mt-4 grid list-disc gap-2 pl-5 text-sm leading-relaxed">
              <li>Which limits came from your own experience and which came from your instructor? Identify every value that still needs confirmation.</li>
              <li>What could erode the smallest margin? Discuss how a change of runway, timing or task could introduce different risks.</li>
              <li>Keep the original limits in view. Avoid loosening them to fit the day. Agree on an alternative and when to reassess it.</li>
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

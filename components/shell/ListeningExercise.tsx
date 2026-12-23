import { useState } from "react";
import type { ClipFlag } from "@/components/scope/useTranscripts";
import { Comparison } from "./Wording";

/** This is an ungraded recall aid. A draft belongs only to this mounted clip
 * and is never used as model input, a search term or a candidate correction. */
export function ListeningExercise({ original, flag, children }: {
  original?: string;
  flag?: ClipFlag;
  children: React.ReactNode;
}) {
  const [view, setView] = useState<"hidden" | "revealed" | "comparison">("hidden");
  const [answer, setAnswer] = useState<string>();
  const show = view !== "hidden";
  const comparing = view === "comparison";

  function reveal(button: HTMLButtonElement) {
    const card = button.closest("li");
    setView(show ? "hidden" : "revealed");
    requestAnimationFrame(() => card?.scrollIntoView({ block: "nearest" }));
  }

  function retry() {
    setAnswer("");
    setView("hidden");
  }

  return (
    <div className="mt-2 text-xs leading-relaxed">
      <p>What callsign, runway or instruction did you hear?</p>
      {answer !== undefined && !comparing && (
        <label className="my-1 block text-text-dim">
          <span>Your answer · This clip only</span>
          <textarea aria-label="What I heard" rows={2} autoFocus maxLength={500} autoComplete="off" spellCheck={false}
            value={answer} onChange={event => setAnswer(event.target.value)}
            className="mt-1 w-full resize-y rounded border border-border-strong bg-bg px-2 py-1 text-base text-text pointer-fine:text-sm" />
        </label>
      )}
      {comparing && original && answer && (
        <Comparison before={answer} after={original} listening flag={flag} />
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        {answer === undefined && !show && (
          <button type="button" className="min-h-8 rounded text-text-dim hover:text-text" onClick={() => setAnswer("")}>
            Write an answer
          </button>
        )}
        {original && (
          <button type="button" className="min-h-8 rounded text-accent-bright hover:underline" aria-expanded={show}
            onClick={event => reveal(event.currentTarget)}>
            {show ? "Hide text" : "Reveal text"}
          </button>
        )}
        {show && original && answer?.trim() && (
          <button type="button" className="min-h-8 rounded hover:underline" aria-expanded={comparing}
            onClick={() => setView(comparing ? "revealed" : "comparison")}>
            {comparing ? "Edit answer" : "Compare words"}
          </button>
        )}
        {comparing && (
          <button type="button" className="min-h-8 rounded text-text-dim hover:text-text" onClick={retry}>
            Clear and retry
          </button>
        )}
      </div>
      {show && original && (
        <p className="text-xs text-text-dim">
          {comparing && "Underlines show wording differences, including shorthand. "}
          Check against the audio. AI transcripts can be wrong.
        </p>
      )}
      {(!original || view === "revealed") && children}
    </div>
  );
}

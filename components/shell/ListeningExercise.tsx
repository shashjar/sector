import { useState } from "react";

/** This is an ungraded recall aid. A draft belongs only to this mounted clip
 * and is never used as model input, a search term or a candidate correction. */
export function ListeningExercise({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  const [write, setWrite] = useState(false);

  function reveal(button: HTMLButtonElement) {
    const card = button.closest("li");
    setShow(!show);
    requestAnimationFrame(() => card?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <div className="mt-2 text-xs leading-relaxed">
      <p>What callsign, runway or instruction did you hear?</p>
      {write && (
        <label className="my-1 block text-text-dim">
          <span>Your answer · This clip only</span>
          <textarea aria-label="What I heard" rows={2} autoFocus maxLength={500} autoComplete="off" spellCheck={false}
            className="mt-1 w-full resize-y rounded border border-border-strong bg-bg px-2 py-1 text-base text-text pointer-fine:text-sm" />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-4">
        {!write && !show && (
          <button type="button" className="min-h-8 rounded text-text-dim hover:text-text" onClick={() => setWrite(true)}>
            Write an answer
          </button>
        )}
        {ready && (
          <button type="button" className="min-h-8 rounded text-accent-bright hover:underline" aria-expanded={show}
            onClick={event => reveal(event.currentTarget)}>
            {show ? "Hide text" : "Reveal text"}
          </button>
        )}
      </div>
      {show && ready && (
        <p className="text-xs text-text-dim">Check against the audio. AI transcripts can be wrong.</p>
      )}
      {(!ready || show) && children}
    </div>
  );
}

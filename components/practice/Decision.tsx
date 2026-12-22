import { useRef, useState } from "react";
import { lessonSources, type ControlId, type LessonStep } from "@/lib/practice/lesson";
import { PatternPreview, PatternSketch } from "./Pattern";
import { Controls } from "./Controls";
import { primaryButton, secondaryButton } from "./Setup";

const actions = {
  decide: "Talk it through", say: "Make your call", point: "Find the control", draw: "Sketch the next leg",
};

export function Decision({ step, guided, reviewed, next, nextLabel, retry, marked, toggleMark }: {
  step: LessonStep;
  guided: boolean;
  reviewed: () => void;
  next: () => void;
  nextLabel: string;
  retry: () => void;
  marked: boolean;
  toggleMark: () => void;
}) {
  const [hint, setHint] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [control, setControl] = useState<ControlId | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [answer, setAnswer] = useState("");
  const review = useRef<HTMLDivElement>(null);
  const verbal = step.mode === "say" || step.mode === "decide";
  return (
    <article className="min-w-0 flex-1 wrap-anywhere">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-[0.12em] text-accent-bright uppercase">{step.phase}</p>
        <button onClick={toggleMark} aria-pressed={marked} className="rounded border border-border px-2 py-2 text-xs text-text-dim aria-pressed:border-accent/60 aria-pressed:text-accent-bright">
          {marked ? "✓ Marked for review" : "Mark for review"}
        </button>
      </div>
      <h1 className="text-2xl font-medium tracking-tight text-[#eef3f8] sm:text-3xl">{step.title}</h1>
      <p className="mt-3 text-base leading-relaxed">{step.scenario}</p>
      {step.radio && (
        <div className="mt-4 rounded-r-lg border-l-2 border-[#78d9df] bg-[#10252c] p-4">
          <p className="font-mono text-xs tracking-[0.1em] text-[#92e6eb] uppercase">Simulated · {step.radio.speaker}</p>
          <blockquote className="mt-2 leading-relaxed text-[#e5f2f5]">“{step.radio.text}”</blockquote>
        </div>
      )}
      {step.id === "runway-conflict" && <div className="mx-auto mt-4 max-w-[21rem]"><PatternPreview conflict /></div>}
      <div className="mt-5 rounded-xl border border-border-strong bg-surface p-4 sm:p-5">
        <h2 className="text-[1.05rem] font-medium leading-relaxed text-[#edf3f8]">{guided ? step.prompt : actions[step.mode]}</h2>
        {verbal && (
          <>
            {!revealed && <p className="mt-1 text-sm leading-relaxed text-text-dim">Say it aloud or type below. The microphone stays off.</p>}
            {(!revealed || answer) && (
              <textarea aria-label="Your response" value={answer} maxLength={800} rows={2} readOnly={revealed}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder={step.mode === "say" ? "Your radio call (optional)" : "Your decision (optional)"}
                className="mt-3 block w-full rounded-lg border border-border-strong bg-bg p-3 text-base placeholder:text-text-faint sm:text-sm" />
            )}
          </>
        )}
        {step.mode === "point" && (
          <div className="mx-auto mt-4 max-w-md">
            <Controls selected={control} onSelect={setControl} answer={revealed ? step.control : undefined} />
          </div>
        )}
        {step.mode === "draw" && (
          <div className="mx-auto mt-4 max-w-[26rem]">
            <PatternSketch leg={step.leg} reveal={revealed} onAttempt={setDrawn} />
          </div>
        )}
        {!revealed && (
          <>
            {hint && guided && <p role="status" className="mt-3 border-l-2 border-accent pl-3 text-sm leading-relaxed">{step.hint}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button className={primaryButton} disabled={step.mode === "point" ? !control : step.mode === "draw" && !drawn}
                onClick={() => {
                  setRevealed(true);
                  reviewed();
                  requestAnimationFrame(() => {
                    review.current?.focus({ preventScroll: true });
                    review.current?.scrollIntoView({ block: "nearest" });
                  });
                }}>
                {step.mode === "say" ? "Compare call" : "Review answer"}
              </button>
              {guided && !hint && <button className={secondaryButton} onClick={() => setHint(true)}>Show hint</button>}
            </div>
          </>
        )}
      </div>
      {revealed && (
        <div className="mt-5 scroll-mb-8 focus:outline-none" tabIndex={-1} ref={review}>
          <h2 className="mb-2 text-lg font-medium text-[#82ebc4]">{step.example ? "One possible call" : "Self-check"}</h2>
          {step.example && <blockquote className="mb-3 text-base leading-relaxed text-text">“{step.example}”</blockquote>}
          <p className="leading-relaxed">{step.review}</p>
          <div className="my-4 flex flex-wrap gap-x-4 gap-y-2">
            {step.sources.map((id) => (
              <a key={id} href={lessonSources[id].url} target="_blank" rel="noreferrer"
                className="text-xs text-text-dim underline underline-offset-4 hover:text-text">
                {lessonSources[id].title} ↗
              </a>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <button className={primaryButton} onClick={next}>{nextLabel} <span aria-hidden="true">→</span></button>
            <button className={secondaryButton} onClick={retry}>Try again</button>
          </div>
        </div>
      )}
    </article>
  );
}

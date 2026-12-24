import { useLayoutEffect, useRef, useState } from "react";
import { compare, stampTime, type Trace } from "@/lib/practice/flight/review";
import { field, heading, help, key, label, primary } from "../../avionics/styles";
import { Comparison } from "./Comparison";
import { Evidence } from "./Evidence";

const tab = key + " grow sm:px-4!";
const control = "min-h-11 min-w-11 cursor-pointer rounded-lg px-2 text-sm text-[#ace5ef] hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-text-dim";
const title = "text-lg font-semibold tracking-tight text-[#edf4fa] sm:text-xl";

function Cursor({ trace, index, choose }: { trace: Trace; index: number; choose: (index: number) => void }) {
  const { times } = trace;
  const at = stampTime(times[index]);
  return <section aria-label="Point selection" className="rounded-xl border border-border-strong bg-surface px-2 pt-2 sm:px-4">
    <label className="flex flex-wrap items-center justify-between gap-x-2 px-2 text-sm" htmlFor="review-point">
      Point {index + 1} of {times.length}
      <span className="font-mono text-[#9be0e4]">{at}</span>
    </label>
    <div className="flex flex-wrap items-center gap-x-2">
      <button className={control} onClick={() => choose(index - 1)} disabled={!index}>← Previous</button>
      <input id="review-point" type="range" min="1" max={times.length} value={index + 1}
        aria-valuetext={`Point ${index + 1} · ${at}`} disabled={times.length === 1}
        className="h-11 min-w-12 flex-1 cursor-pointer accent-accent-bright"
        onChange={event => choose(event.target.valueAsNumber - 1)} />
      <button className={control} onClick={() => choose(index + 1)} disabled={index === times.length - 1}>Next →</button>
    </div>
  </section>;
}

function Reflection({ trace, index, explanation, write, transcript }: {
  trace: Trace; index: number; explanation: string; write: (text: string) => void; transcript: boolean;
}) {
  const [open, setOpen] = useState(false);
  const result = open && compare(trace, index, explanation);
  const button = useRef<HTMLButtonElement>(null);
  const comparison = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { if (open) comparison.current?.focus(); }, [open]);
  return <section aria-label="Your reflection" className="min-w-0 space-y-3 rounded-xl border border-border-strong bg-surface p-3 sm:p-5">
    {result ? <p className={label}>Your explanation</p> :
      <label className={heading + " block"} htmlFor="reflection">What did you expect next, and why?</label>}
    {result ? <p className="whitespace-pre-wrap text-sm text-[#a3e5e8]">{explanation}</p> :
      <textarea id="reflection" className={field + " block resize-y py-2"} value={explanation}
        autoComplete="off" spellCheck={false} rows={3} maxLength={600} aria-describedby="writing"
        onChange={e => write(e.currentTarget.value)} />}
    {!result && <p id="writing" className={help}>Use your own words. Uncertainty is useful. Notes stay with this point in this tab.</p>}
    <button className={(result ? key : primary) + " w-full"} ref={button}
      disabled={!explanation.trim()} aria-expanded={!!result} onClick={() => {
        if (open) button.current?.focus();
        setOpen(!open);
      }}>{result ? "Hide comparison" : "Show comparison"}</button>
    {result && <>
      <h2 tabIndex={-1} ref={comparison} className={title + " scroll-mt-12"}>Compare with the record</h2>
      <Comparison record={result} tick={trace.times[index]} transcript={transcript} />
    </>}
  </section>;
}

// Client-side leaf for a stopped attempt. Clearing dismisses the detached
// evidence. The caller supplies no model, transmitter, retry or seek callback.
export function DecisionReview({ traces, examples = false, modal = false, dismiss }: {
  traces: readonly (Trace | null)[]; examples?: boolean; modal?: boolean; dismiss: () => void;
}) {
  const [choice, choose] = useState(0);
  const [point, select] = useState<number | null>(null);
  const [transcript, toggle] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    node.querySelector<HTMLInputElement>("#review-point:not(:disabled)")?.focus({ preventScroll: true });
    return () => node.close();
  }, []);
  const scroll = useRef<HTMLDivElement>(null);
  const trace = traces[choice];
  const index = trace ? point !== null && point < trace.times.length ? point : trace.times.indexOf(trace.focus) : 0;
  const note = JSON.stringify([trace?.run, trace?.attempt, choice, trace?.times[index]]);

  const Container = modal ? "div" : "main";
  const content = <Container className="flex h-dvh min-w-0 flex-col bg-bg text-text [overflow-wrap:anywhere]">
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-1 border-b border-border bg-surface px-2 sm:px-6">
      <strong className="font-mono text-xs text-accent-bright uppercase">Simulation · Fictional field</strong>
      <span className="hidden font-mono text-xs text-text-dim sm:inline">Alder Bend · N734KT · Read only</span>
      <button className={control} onClick={() => confirm.current?.showModal()}>Clear review</button>
    </header>
    <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[68rem] space-y-3 p-2 sm:space-y-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Decision review</h1>
            <p className={help}>{examples ? "Modeled examples · " : ""}Read only · No calls or movement</p>
          </div>
          {traces.length > 1 && <div role="group" aria-label="Attempt" className="grid grow grid-cols-4 gap-1 sm:flex sm:grow-0 sm:flex-wrap">
            {traces.map((t, i) => <button key={i} className={tab + " max-sm:px-1! max-sm:text-xs!"} aria-pressed={i === choice} onClick={() => {
              if (i !== choice) { choose(i); select(null); }
            }}>{t?.title ?? "Unavailable"}</button>)}
          </div>}
        </div>
        {trace ? <>
          <Cursor trace={trace} index={index} choose={select} />
          <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-x-1">
                <h2 className={heading}>At this point</h2>
                <button className={control + " aria-pressed:underline"} aria-pressed={transcript}
                  onClick={() => toggle(!transcript)}>Transcript only</button>
              </div>
              <Evidence key={choice} trace={trace} index={index} transcript={transcript} jump={i => {
                select(i);
                scroll.current?.scrollTo(0, 0);
                scroll.current?.querySelector<HTMLInputElement>("#review-point")?.focus();
              }} />
            </div>
            <Reflection key={note} trace={trace} index={index} transcript={transcript}
              explanation={notes[note] ?? ""} write={text => setNotes({ ...notes, [note]: text })} />
          </div>
        </> : <p role="alert">Evidence unavailable. This attempt cannot be compared.</p>}
      </div>
    </div>
    <dialog ref={confirm} aria-labelledby="clear-title" className="m-auto max-w-[min(92vw,24rem)] space-y-3 rounded-xl border border-border-strong bg-surface p-4 text-text backdrop:bg-black/75">
      <p className={label}>Simulation · Fictional field</p>
      <h2 className={title} id="clear-title">Clear this review?</h2>
      <p className="text-sm">Discard all reflections and close the review. The original attempts stay unchanged.</p>
      <div className="flex flex-wrap gap-2">
        <button className={tab} onClick={() => confirm.current?.close()}>Keep review</button>
        <button className={primary + " grow"} onClick={() => { confirm.current?.close(); dismiss(); }}>Clear and close</button>
      </div>
    </dialog>
  </Container>;
  return modal ? <dialog ref={dialog} aria-label="Decision review"
    className="fixed inset-0 h-dvh max-h-none w-full max-w-none bg-bg text-text" onCancel={event => {
      event.preventDefault();
      confirm.current?.showModal();
    }}>{content}</dialog> : content;
}

"use client";

import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { MAX_CALL_LENGTH } from "@/lib/practice/flight/calls";
import { usable, type DraftReview } from "@/lib/practice/flight/recognition";

const action = "min-h-11 rounded-lg border border-border-strong px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";
const primary = "min-h-11 rounded-lg bg-accent-bright px-3 py-2 text-sm font-semibold text-bg disabled:opacity-60";

function Original({ text, uncertain }: { text: string; uncertain: readonly { start: number; end: number }[] }) {
  const words: ReactNode[] = [];
  let previous = 0;
  for (const { start, end } of uncertain) {
    words.push(text.slice(previous, start),
      <mark key={start} className="bg-accent-wash font-semibold text-accent-bright underline">{text.slice(start, end)}</mark>);
    previous = end;
  }
  words.push(text.slice(previous));
  return <p className="whitespace-pre-wrap text-base wrap-anywhere">{words}</p>;
}

type Props = {
  review: DraftReview;
  occupied: boolean;
  stage: (words: string) => boolean;
  playbackCaption?: string;
};

// Private component. The host owns the take and the separate typed editor.
export function TranscriptDraft({ review, occupied, stage, playbackCaption }: Props) {
  const { phase, playing, note, proposal } = useSyncExternalStore(review.subscribe, review.read, review.read);
  const hint = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const active = phase === "ready" && !!proposal;
  const closed = phase === "closed";
  const waiting = phase === "waiting";
  useLayoutEffect(() => { review.check(); });
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    window.addEventListener("pagehide", review.discard, options);
    window.addEventListener("blur", review.discard, options);
    document.addEventListener("visibilitychange", () => { if (document.hidden) review.discard(); }, options);
    return () => lifetime.abort();
  }, [review]);
  useLayoutEffect(() => {
    // While a result is pending the pilot can switch to typing. A late
    // response must never redirect the next keystroke away from that call.
    if (active && document.activeElement === document.body) editor.current?.focus({ preventScroll: true });
  }, [active]);

  return <section aria-label="Review your take" className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-3 sm:p-4"
    onKeyDown={event => {
      if (event.key === "Escape" && !event.nativeEvent.isComposing && !closed) {
        event.preventDefault();
        event.stopPropagation();
        review.discard();
      }
    }}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="label">{proposal ? "Tentative words" : "Private take"}</h2>
      {!closed && <button type="button" className={action} disabled={waiting} onClick={review.replay}>
        {playing ? "Stop replay" : "Replay take"}
      </button>}
    </div>
    {playing && <p role="status" className="whitespace-pre-wrap rounded-lg bg-bg p-3 text-sm wrap-anywhere">
      {playbackCaption || "Playing take…"}
    </p>}
    <div role="status" className="text-sm text-accent-bright empty:hidden">{note}</div>
    {proposal ? <>
      <Original {...proposal} />
      <div className="space-y-1">
        <label htmlFor={hint + "-draft"} className="text-sm font-medium">Edit your draft</label>
        <p id={hint} className="text-sm text-text-dim wrap-anywhere">
          {proposal.uncertain.length > 0
            ? "Uncertain words · " + proposal.uncertain.map(({ start, end }) => "“" + proposal.text.slice(start, end) + "”").join(", ")
            : "Listen for changes or missing words."}
        </p>
        <textarea id={hint + "-draft"} ref={editor} aria-describedby={hint} value={proposal.edited}
          maxLength={MAX_CALL_LENGTH} rows={3} autoComplete="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
          className="block w-full min-w-0 rounded-lg border border-border-strong bg-bg p-2 text-base"
          onChange={event => review.edit(event.target.value)} />
      </div>
      <p className="text-sm text-text-dim" role="status">{occupied ? "Your typed call is safe. Clear it first to use this draft."
        : "Confirm to move the words to Your call. Nothing is sent."}</p>
    </> : phase === "ready" && <p id={hint} className="text-sm leading-5">
      Allow one draft from this take. Review and correct it before you decide what to send.
    </p>}
    {!closed && <div className="flex flex-wrap gap-2">
      {phase === "ready" && (proposal
        ? <button type="button" className={primary} disabled={playing || occupied || !usable(proposal.edited)}
            onClick={() => review.confirm(proposal.edited, stage)}>Confirm draft</button>
        : <button type="button" className={primary} disabled={playing} aria-describedby={hint}
            onClick={() => review.request()}>Draft this take</button>)}
      <button type="button" className={action} onClick={review.discard}>Discard take</button>
    </div>}
  </section>;
}

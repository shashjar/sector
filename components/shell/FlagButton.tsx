import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ClipFlag } from "@/components/scope/useTranscripts";

type FlagProps = { flag?: ClipFlag; onSave: (flag?: ClipFlag) => void };

export function FlagButton({ flag, onSave }: FlagProps) {
  const [open, setOpen] = useState(false);
  const action = flag ? "Edit error flag" : "Flag an error";

  return (
    <>
      <button type="button" aria-label={action} title={action} aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`grid size-8 place-items-center rounded hover:bg-bg ${flag ? "text-accent-bright" : "text-text-dim hover:text-text"}`}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill={flag ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
          <path d="M3 15V2c4-3 6 3 10 0v7c-4 3-6-3-10 0" strokeLinejoin="round" />
        </svg>
      </button>
      {open && createPortal(<FlagForm flag={flag} onSave={onSave} dismiss={() => setOpen(false)} />, document.body)}
    </>
  );
}

function FlagForm({ flag, onSave, dismiss }: FlagProps & { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [callsign, setCallsign] = useState(!!flag && flag !== "Transcript error");
  const [words, setWords] = useState(!!flag && flag !== "Incorrect callsign");
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  function save(value?: ClipFlag) {
    dialog.current?.close();
    onSave(value);
  }

  return (
    <dialog ref={dialog} aria-label="Flag a transmission" onClose={dismiss}
      className="m-auto w-96 max-w-[calc(100vw-1.5rem)] rounded-lg border border-border-strong bg-surface p-4 text-sm text-text shadow-xl backdrop:bg-black/70">
      <header className="mb-2 flex items-center justify-between">
        <h2 className="font-medium">What sounds wrong?</h2>
        <button type="button" aria-label="Cancel" className="size-8 rounded hover:bg-surface-2" onClick={() => dialog.current?.close()}>✕</button>
      </header>
      <p className="text-xs leading-relaxed text-text-dim">Flag the whole clip for local review. Sector shows only the original text and excludes the clip from aircraft history and callsign suggestions. Nothing is sent.</p>
      <div className="my-3">
        <label className="flex min-h-10 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-4 accent-accent" checked={callsign} onChange={e => setCallsign(e.target.checked)} />
          Incorrect callsign
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-4 accent-accent" checked={words} onChange={e => setWords(e.target.checked)} />
          Transcript error
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {flag && <button type="button" className="min-h-9 rounded px-2 hover:bg-surface-2" onClick={() => save()}>Clear flag</button>}
        <button type="button" disabled={!callsign && !words}
          className="h-9 rounded bg-accent-bright px-3 font-medium text-bg hover:bg-accent disabled:opacity-50"
          onClick={() => save(callsign && words ? "Callsign and transcript errors" : callsign ? "Incorrect callsign" : "Transcript error")}>
          Save flag
        </button>
      </div>
    </dialog>
  );
}

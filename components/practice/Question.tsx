import { useRef, useState } from "react";

const QUESTION_KEY = "sector.practice.ksql.question.v1";

export function Question({ initial = "", onSaved }: { initial?: string; onSaved?: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState("");
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      try {
        const value = text.trim();
        if (value) localStorage.setItem(QUESTION_KEY, value);
        else localStorage.removeItem(QUESTION_KEY);
        onSaved?.(value);
        setStatus(value ? "Saved on this device." : "Question cleared.");
      } catch {
        setStatus("Storage is unavailable. Copy your question before leaving.");
      }
    }}>
      <label className="block text-sm font-medium">
        One question for my instructor
        <textarea maxLength={600} rows={3} value={text}
          placeholder="What would I like to revisit before the flight?"
          onChange={(event) => { setText(event.target.value); setStatus(""); }}
          className="mt-2 block w-full resize-y rounded-lg border border-border-strong bg-bg p-3 text-base font-normal leading-relaxed placeholder:text-text-faint sm:text-sm" />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="submit" className="rounded-lg border border-border-strong px-3 py-2 text-sm hover:bg-surface-2">
          {text.trim() || !initial ? "Save question" : "Clear question"}
        </button>
        <span role="status" className="text-xs text-text-dim">{status || "Stored only in this browser."}</span>
      </div>
    </form>
  );
}

export function QuestionDialog() {
  const modal = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="shrink-0 rounded-lg border border-border-strong px-3 py-2 text-xs hover:bg-surface-2 sm:text-sm"
        onClick={() => {
          try { setSaved(localStorage.getItem(QUESTION_KEY) ?? ""); } catch { setSaved(""); }
          setOpen(true);
          modal.current?.showModal();
        }}>
        <span className="hidden sm:inline">Instructor </span>Question
      </button>
      <dialog ref={modal} onClose={() => setOpen(false)}
        className="m-auto w-[28rem] max-w-[94vw] rounded-xl border border-border-strong bg-surface p-5 text-text backdrop:bg-black/75"
        aria-label="Instructor question">
        <form method="dialog" className="mb-3 flex items-center justify-between">
          <span className="label">KSQL · Practice notes</span>
          <button className="rounded p-2 text-sm hover:bg-surface-2">Close</button>
        </form>
        {open && <Question initial={saved} onSaved={setSaved} />}
      </dialog>
    </>
  );
}

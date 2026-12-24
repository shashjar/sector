import { useEffect, useRef, useState } from "react";

const QUESTION_KEY = "sector.practice.ksql.question.v1";

// An empty string means there is no question. A failed read leaves it unknown.
function readQuestion(): string | null {
  try {
    return localStorage.getItem(QUESTION_KEY) ?? "";
  } catch {
    return null;
  }
}

function Question({ initial }: { initial: string | null }) {
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial ?? "");
  const [review, setReview] = useState(false);
  const [status, setStatus] = useState("");
  const preview = useRef<HTMLDivElement>(null);
  const value = text.trim();

  // Move keyboard focus off the submit button for each new conflict.
  useEffect(() => {
    if (review) preview.current?.focus();
  }, [review, saved]);

  function submit() {
    // Recheck even on confirmation. Another tab may have edited or cleared it.
    const current = readQuestion();
    if (current === null) {
      setStatus(saved === null ? "Still unable to read." : "Cannot check for changes. Copy your draft before closing.");
      return;
    }
    if (saved !== current) {
      setSaved(current);
      setStatus("");
      // A retry only reads. Fill an untouched editor or show both versions.
      if (saved === null && !value) setText(current);
      else if (saved === null && !current) setStatus("No saved question. Your draft is ready to save.");
      else setReview(current !== value);
      return;
    }

    try {
      if (value) localStorage.setItem(QUESTION_KEY, value);
      else localStorage.removeItem(QUESTION_KEY);
    } catch {
      setStatus("Change not saved. Try again or copy your draft before closing.");
      return;
    }
    setSaved(value);
    setText(value);
    setReview(false);
    setStatus(value ? "Saved on this device." : "Question cleared.");
  }

  let action = value || !saved ? "Save question" : "Clear question";
  if (saved === null) action = "Retry reading";
  else if (review && saved) action = value ? "Replace saved question" : "Clear saved question";
  else if (review && value) action = "Restore question";

  return (
    <form className="min-h-0 overflow-y-auto px-[12px] py-3 wrap-anywhere @2xs:px-5 @2xs:pb-5"
      onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <label className="block text-sm font-medium">
        One question for my instructor
        <textarea maxLength={600} rows={3} value={text}
          placeholder="What would I like to revisit before the flight?"
          onChange={(event) => { setText(event.target.value); setStatus(""); }}
          className="mt-2 block w-full scroll-my-[6px] resize-y rounded-lg border border-border-strong bg-bg p-[12px] text-base font-normal leading-relaxed placeholder:text-text-faint @2xl:text-sm" />
      </label>
      {saved === null && (
        <p role="alert" className="mt-3 text-sm text-accent-bright">
          Cannot read the saved question. Copy your draft before closing.
        </p>
      )}
      {review && (
        <div role="alert" ref={preview} tabIndex={-1} className="mt-3 rounded-lg border border-border p-3 text-sm">
          <p className="text-accent-bright">{saved ? "Currently saved" : "The saved question was cleared."}</p>
          {saved && <p className="mt-1 max-h-30 overflow-y-auto whitespace-pre-wrap wrap-anywhere">{saved}</p>}
          <p className="mt-2 text-xs text-text-dim">Close to discard your draft without making changes.</p>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {/* A retry can become a save, or a conflict can change under the pointer.
            Require a fresh activation before acting on the new value. */}
        <button type="submit" disabled={saved === "" && !value}
          onClick={event => { if (event.detail > 1) event.preventDefault(); }}
          onKeyDown={event => { if (event.key === "Enter" && event.repeat) event.preventDefault(); }}
          className="min-h-11 rounded-lg border border-border-strong px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-50">
          {action}
        </button>
        <span role="status" className="text-xs text-text-dim">{status || (saved !== null && !review && "Saves only in this browser.")}</span>
      </div>
    </form>
  );
}

export function QuestionDialog() {
  const modal = useRef<HTMLDialogElement>(null);
  const [initial, setInitial] = useState<string | null>();
  return (
    <>
      <button type="button" className="min-h-[44px] rounded-lg border border-border-strong px-3 text-xs hover:bg-surface-2 @max-2xs:flex-1 @2xl:text-sm"
        onClick={event => {
          // WebKit clicks can leave focus on the body. Give the dialog a return target.
          event.currentTarget.focus({ preventScroll: true });
          setInitial(readQuestion());
          modal.current?.showModal();
        }}>
        <span className="hidden @2xl:inline">Instructor </span>Question
      </button>
      {/* Reset on dismissal. A queued close event could clear a reopened editor. */}
      <dialog ref={modal} onCancel={() => setInitial(undefined)}
        className="m-auto max-h-[92dvh] w-[28rem] max-w-[94vw] rounded-xl border border-border-strong bg-surface text-text backdrop:bg-black/75 open:flex open:flex-col"
        aria-label="Instructor question">
        <form method="dialog" onSubmit={() => setInitial(undefined)}
          className="flex shrink-0 items-center justify-between gap-1 border-b border-border px-[12px] py-[4px] @2xs:px-5">
          <span className="label">KSQL · <span className="@max-2xs:hidden">Practice </span>notes</span>
          <button className="min-h-[44px] shrink-0 rounded px-[4px] text-sm hover:bg-surface-2">Close</button>
        </form>
        {initial !== undefined && <Question initial={initial} />}
      </dialog>
    </>
  );
}

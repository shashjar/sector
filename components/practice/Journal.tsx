import { useEffect, useRef, useState, type RefObject } from "react";
import {
  createEntry, journalFieldLimit, journalKey, openItems, parseJournal, setItemDone,
  type JournalEntry, type JournalDraft,
} from "@/lib/practice/journal";
import { primaryButton } from "./Setup";

function readJournal() {
  try {
    return parseJournal(localStorage.getItem(journalKey));
  } catch {
    return null;
  }
}

export function usePracticeJournal() {
  const [entries, setEntries] = useState<JournalEntry[] | null>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    function refresh() {
      setEntries(readJournal());
      setFailed(false);
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === journalKey) refresh();
    }
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function update(change: (current: JournalEntry[]) => JournalEntry[]) {
    // Include edits already saved in other tabs, even before the storage event.
    const current = readJournal();
    if (!current) {
      setEntries(null);
      return false;
    }
    const next = change(current);
    try {
      if (next.length) localStorage.setItem(journalKey, JSON.stringify(next));
      else localStorage.removeItem(journalKey);
    } catch {
      setFailed(true);
      return false;
    }
    setEntries(next);
    setFailed(false);
    return true;
  }

  return {
    entries: entries ?? [],
    error: !entries ? "Cannot read this browser’s journal. Copy any new notes before leaving."
      : failed ? "Change not saved. Check browser storage and try again." : "",
    add: (entry: JournalEntry) => update((current) => [entry, ...current]),
    remove: (id: string) => update((current) => current.filter((item) => item.id !== id)),
    setDone: (id: string, index: number, done: boolean) => update((current) => setItemDone(current, id, index, done)),
  };
}

type Journal = ReturnType<typeof usePracticeJournal>;

function RepeatItem({ id, index, text, done, setDone }: JournalEntry["repeat"][number] & {
  id: string;
  index: number;
  setDone: Journal["setDone"];
}) {
  return (
    <label className="flex min-h-10 cursor-pointer items-start gap-2.5 py-2 text-sm leading-relaxed wrap-anywhere">
      <input className="mt-0.5 size-4 shrink-0 accent-accent-bright" type="checkbox" checked={done}
        onChange={(event) => setDone(id, index, event.target.checked)} />
      <span className={done ? "text-text-dim line-through" : undefined}>{text}</span>
    </label>
  );
}

export function JournalBrief({ journal }: { journal: Journal }) {
  const items = openItems(journal.entries);
  if (!items.length) return null;
  return (
    <section aria-label="From your practice journal" className="my-4 rounded-xl border border-border-strong bg-surface p-4">
      <h2 className="text-sm font-medium text-accent-bright">To repeat · {items.length} open</h2>
      <p className="mt-1 text-xs leading-relaxed text-text-dim">
        Check off items as you practice. Reopen them in Journal.
      </p>
      <div className="mt-1 max-h-40 overflow-y-auto pr-1">
        {items.map((item) => <RepeatItem key={item.id + ":" + item.index} {...item} setDone={journal.setDone} />)}
      </div>
      {journal.error && <p role="alert" className="text-sm text-accent-bright">{journal.error}</p>}
    </section>
  );
}

const empty: JournalDraft = { well: "", surprise: "", repeat: "" };
const labels = {
  well: "What went well?",
  surprise: "What surprised me?",
  repeat: "What to repeat",
};
const action = "min-h-10 rounded px-2 text-sm hover:bg-surface-2";

export function JournalDialog({ modal, journal }: {
  modal: RefObject<HTMLDialogElement | null>;
  journal: Journal;
}) {
  const [draft, setDraft] = useState(empty);
  const [history, setHistory] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const body = useRef<HTMLDivElement>(null);
  function show(saved: boolean, message = "") {
    setHistory(saved);
    setConfirm(null);
    setStatus(message);
    body.current?.scrollTo(0, 0);
  }

  return (
    <dialog ref={modal} aria-label="Practice journal" onClose={() => show(false)}
      className="m-auto max-h-[92dvh] w-[32rem] max-w-[94vw] rounded-2xl border border-border-strong bg-surface text-text backdrop:bg-black/75 open:flex open:flex-col">
      <div className="shrink-0 border-b border-border px-4 pt-2 pb-3 sm:px-6 sm:pt-3 sm:pb-4">
        <form method="dialog" className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium tracking-tight">Practice journal</h2>
          <button className={action}>Close</button>
        </form>
        <div className="mt-2 flex rounded-lg border border-border-strong bg-bg p-0.5">
          {[false, true].map((saved) => (
            <button key={String(saved)} aria-pressed={history === saved} onClick={() => show(saved)}
              className="min-h-10 flex-1 rounded-md px-1 text-sm text-text-dim hover:text-text aria-pressed:bg-surface-2 aria-pressed:text-accent-bright">
              {saved ? `Saved (${journal.entries.length})` : "New entry"}
            </button>
          ))}
        </div>
        {journal.error && <p role="alert" className="mt-3 text-sm text-accent-bright">{journal.error}</p>}
      </div>
      <div ref={body} className="min-h-0 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6 sm:py-4">
        <p role="status" className="text-sm text-accent-bright empty:hidden">{!journal.error && status}</p>
        {history ? (
          <>
            {!journal.entries.length && !journal.error && <p className="text-sm text-text-dim">No saved entries yet.</p>}
            {journal.entries.map((item) => (
              <article key={item.id} className="mt-3 rounded-xl border border-border bg-bg p-4 text-sm leading-relaxed wrap-anywhere">
                <time className="font-mono text-xs text-accent-bright" dateTime={new Date(item.savedAt).toISOString()}>
                  {new Date(item.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </time>
                {(["well", "surprise"] as const).map((field) => item[field] && (
                  <div key={field} className="mt-3">
                    <h3 className="font-medium text-text-dim">{labels[field]}</h3>
                    <p className="whitespace-pre-wrap">{item[field]}</p>
                  </div>
                ))}
                {item.repeat.length > 0 && (
                  <div className="mt-3">
                    <h3 className="font-medium text-text-dim">{labels.repeat}</h3>
                    {item.repeat.map((task, index) => <RepeatItem key={index} id={item.id} index={index} {...task} setDone={journal.setDone} />)}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-1.5">
                  {confirm === item.id ? (
                    <>
                      <button className={action} onClick={() => setConfirm(null)}>Cancel</button>
                      <button className={action + " text-[#ffa592]"} onClick={() => {
                        if (journal.remove(item.id)) show(true, "Entry removed.");
                      }}>Confirm removal</button>
                    </>
                  ) : (
                    <button className={action + " text-text-dim"} onClick={() => setConfirm(item.id)}>Remove entry</button>
                  )}
                </div>
              </article>
            ))}
          </>
        ) : (
          <form autoComplete="off" className="grid gap-2.5 sm:gap-4" onSubmit={(event) => {
            event.preventDefault();
            const entry = createEntry(draft);
            if (entry && journal.add(entry)) {
              setDraft(empty);
              show(true, "Entry saved.");
            }
          }}>
            {(["well", "surprise", "repeat"] as const).map((field) => (
              <label key={field} className="text-sm">
                {labels[field]}
                {draft[field].length >= journalFieldLimit - 100 && (
                  <span className="float-right text-xs text-text-dim">{draft[field].length} / {journalFieldLimit}</span>
                )}
                <textarea rows={2} value={draft[field]} maxLength={journalFieldLimit} aria-label={labels[field]}
                  className="mt-1.5 block w-full resize-y rounded-lg border border-border-strong bg-bg px-3 py-1.5 text-base sm:py-2 sm:text-sm"
                  onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
                {field === "repeat" && (
                  <span className="mt-1.5 block text-xs leading-relaxed text-text-dim">
                    One item per line. Open items appear in your next KSQL lesson briefing.
                  </span>
                )}
              </label>
            ))}
            <p className="text-xs leading-relaxed text-text-dim">Saved only in this browser. Anyone using this profile can read your entries.</p>
            <button type="submit" className={primaryButton} disabled={!Object.values(draft).some((value) => value.trim())}>Save entry</button>
          </form>
        )}
      </div>
    </dialog>
  );
}

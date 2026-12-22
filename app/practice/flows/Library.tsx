import { useRef } from "react";
import { compare, type SavedFlow } from "@/lib/practice/flows";
import { kicker, quiet, secondary } from "./styles";

function status({ sheet, round }: SavedFlow) {
  if (!round) return "Checklist";
  if (round.stage === "recall") return `Paused · recall item ${round.cursor.row + 1}`;
  const { complete, reference } = compare(sheet, round);
  return complete ? "Review" : `Paused · ${reference} of ${sheet.items.length} reviewed`;
}

export function Library({ entries, open, remove, clear, failed }: {
  entries: SavedFlow[];
  open: (entry: SavedFlow, recallOnly?: boolean) => boolean;
  remove: (id: string) => void;
  clear: () => void;
  failed: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className={secondary} onClick={() => dialog.current?.showModal()}>Saved ({entries.length})</button>
      <dialog ref={dialog} aria-label="Saved flows"
        className="m-auto max-h-[90dvh] w-[32rem] max-w-[calc(100vw-1.5rem)] overflow-auto overscroll-contain rounded-xl border border-border-strong bg-surface text-text shadow-2xl backdrop:bg-black/60">
        <header className="sticky top-0 flex items-center justify-between border-b border-border bg-surface px-4 py-2">
          <h2 className="font-medium">Saved flows</h2>
          <button className={quiet} onClick={() => dialog.current?.close()}>Close</button>
        </header>
        <div className="space-y-4 p-4">
          <p className="text-sm leading-relaxed text-text-dim">
            {entries.length
              ? "Each copy keeps its original reference. Confirm the revision still applies to your aircraft."
              : "Saved checklists, paused rounds and reviews appear here. You decide what to keep in this browser."}
          </p>
          {failed && <p role="alert" className="text-sm text-accent-bright">Couldn’t change saved flows. Check browser storage.</p>}
          <ul className="space-y-3">
            {entries.map(item => (
              <li key={item.id} className="rounded-lg border border-border-strong bg-bg">
                <button className="block w-full min-w-0 rounded-t-lg p-3 text-left text-sm wrap-anywhere hover:bg-surface-2"
                  onClick={() => { if (open(item)) dialog.current?.close(); }}>
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className={kicker}>{status(item)}</span>
                    <span className="text-xs text-text-dim">{new Date(item.savedAt).toLocaleString()}</span>
                  </span>
                  <span className="mt-1 block font-medium text-text">{item.sheet.title} · {item.sheet.aircraft}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-text-dim">
                    {item.sheet.source} · Revision {item.sheet.revision}{item.sheet.section && ` · ${item.sheet.section}`}
                  </span>
                </button>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3">
                  <button className="min-h-10 text-sm text-accent-bright hover:underline"
                    onClick={() => { if (open(item, true)) dialog.current?.close(); }}>Recall without preview</button>
                  <button className={quiet} aria-label={`Remove ${item.sheet.title} · ${status(item)}`}
                    onClick={() => {
                      if (confirm(`Remove this saved copy of “${item.sheet.title}” from this browser?`)) remove(item.id);
                    }}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
          {entries.length > 1 && (
            <button className={quiet} onClick={() => {
              if (confirm("Remove all saved flow checklists, paused rounds and reviews from this browser?")) clear();
            }}>Remove all saved flows</button>
          )}
        </div>
      </dialog>
    </>
  );
}

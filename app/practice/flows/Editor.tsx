import { useRef, useState } from "react";
import { prepareSheet, sourceLimit, titleLimit, type Sheet } from "@/lib/practice/flows";
import { Sequence } from "./Sequence";
import { card, field, kicker, primary, secondary } from "./styles";

type Detail = Exclude<keyof Sheet, "items">;
const details: { key: Detail; label: string }[] = [
  { key: "title", label: "Flow name" },
  { key: "aircraft", label: "Aircraft and configuration" },
  { key: "source", label: "Checklist source" },
  { key: "revision", label: "Revision or effective date" },
  { key: "section", label: "Page or section (optional)" },
];

export function Editor({ draft, update, start, save, stored, canSave }: {
  draft: Sheet;
  update: (sheet: Sheet) => void;
  start: (sheet: Sheet) => void;
  save: (sheet: Sheet) => void;
  stored: boolean;
  canSave: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");

  function proceed(action: (sheet: Sheet) => void) {
    if (!form.current?.reportValidity()) return;
    const sheet = prepareSheet(draft);
    if (!sheet) {
      setError("Complete the reference details and enter at least one checklist item.");
      return;
    }
    setError("");
    action(sheet);
  }

  return (
    <form ref={form} autoComplete="off" onSubmit={event => event.preventDefault()} onChange={() => setError("")}>
      <p className={kicker}>Ground study · Your checklist</p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Flow rehearsal</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-text-dim sm:text-base">
        Enter a flow from your own checklist. Rehearse it from memory, pause if interrupted, then compare the two sequences item by item.
      </p>
      <div className="mt-6 grid items-start gap-4 md:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.4fr)] lg:gap-6">
        <section className={card}>
          <h2 className="mb-4 font-medium">Reference details</h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
            {details.map(({ key, label }) => (
              <label key={key} className={`min-w-0 text-sm ${key === "source" ? "sm:col-span-2 md:col-span-1" : ""}`}>
                {label}
                <input type="text" className={field} required={key !== "section"} value={draft[key]}
                  autoCorrect="off" spellCheck={false} maxLength={key === "source" ? sourceLimit : titleLimit}
                  placeholder={key === "source" ? "Document title" : undefined}
                  onChange={event => update({ ...draft, [key]: event.target.value })} />
              </label>
            ))}
          </div>
        </section>
        <section className={card}>
          <h2 className="font-medium">Checklist order</h2>
          <p className="mt-1 mb-4 text-sm leading-relaxed text-text-dim">
            Keep the original wording and sequence. Press Enter for another item or paste several lines at once. Empty rows are skipped.
          </p>
          <Sequence items={draft.items} update={items => update({ ...draft, items })} />
          <p className="mt-5 rounded-lg border border-border-strong bg-bg p-3 text-xs leading-relaxed text-text-dim">
            For study only. Sector can’t check the source, revision or applicability to your aircraft.
            Resolve discrepancies with your instructor before practicing.
          </p>
        </section>
      </div>
      <div className="bottom-0 mt-5 border-t border-border bg-bg/95 py-3 backdrop-blur-sm [@media(min-width:768px)_and_(min-height:520px)]:sticky">
        {error && <p role="alert" className="mb-2 text-sm text-accent-bright">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-sm text-xs leading-relaxed text-text-dim">
            {stored ? "Checklist saved in this browser. Edits can be saved as a new copy."
              : "Nothing is uploaded. Saving keeps a copy for anyone using this browser profile."}
          </p>
          <div className="flex grow flex-wrap gap-2 sm:grow-0">
            <button type="button" className={`${secondary} grow`} disabled={!canSave || stored}
              onClick={() => proceed(save)}>{stored ? "Saved" : "Save a copy"}</button>
            <button type="button" className={`${primary} grow`} onClick={() => proceed(start)}>Start recall →</button>
          </div>
        </div>
      </div>
    </form>
  );
}

export function Reference({ sheet }: { sheet: Sheet }) {
  return (
    <section aria-label="Checklist reference" className="mb-5 min-w-0 wrap-anywhere">
      <p className={kicker}>{sheet.aircraft}</p>
      <h1 className="mt-1 text-2xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">{sheet.title}</h1>
      <p className="mt-2 text-sm text-text-dim">
        {sheet.source} · Revision {sheet.revision}{sheet.section && ` · ${sheet.section}`}
      </p>
    </section>
  );
}

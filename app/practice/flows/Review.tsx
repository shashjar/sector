import { useEffect, useRef, useState } from "react";
import {
  compare, labels, noteLimit, recordDecision, undoDecision,
  type Decision, type Review, type Sheet,
} from "@/lib/practice/flows";
import { card, field, kicker, primary, quiet, secondary } from "./styles";

function Item({ title, number, value }: { title: string; number: number; value?: string }) {
  return (
    <div className={card}>
      <h3 className={kicker}>{title}{value && ` · ${number + 1}`}</h3>
      {value ? <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{value}</p>
        : <p className="mt-2 text-sm text-text-dim">No items left</p>}
    </div>
  );
}

interface Props {
  sheet: Sheet;
  attempt: Review;
  update: (next: Review) => void;
}

/** The learner explicitly chooses alignment, including at the ends of the lists. */
export function ReviewPair({ sheet, attempt, update }: Props) {
  const { reference, memory } = compare(sheet, attempt);
  const cards = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // After using the buttons on a phone, bring the next pair back into view.
    cards.current?.scrollIntoView({ block: "nearest" });
  }, [attempt.decisions.length]);
  const item = sheet.items[reference];
  const recalled = attempt.items[memory];
  const decide = (kind: Decision["kind"]) => update(recordDecision(sheet, attempt, kind));
  return (
    <section aria-label="Compare sequences">
      <h2 className="text-lg font-medium">Compare with your checklist</h2>
      <p className="mt-1 text-sm leading-relaxed text-text-dim">
        Check every detail yourself, including wording and order. Mark any uncertainty for instructor review.
      </p>
      <div className="my-5" aria-live="polite" aria-atomic="true">
        <div className="mb-2 flex flex-wrap justify-between gap-1 text-xs text-text-dim">
          <span>{reference} of {sheet.items.length} checklist items reviewed</span>
          <span>{memory} of {attempt.items.length} recall items reviewed</span>
        </div>
        <div className="mb-4 h-1 overflow-hidden rounded-full bg-border">
          <div className="h-full bg-accent" style={{ width: `${100 * (reference + memory) / (sheet.items.length + attempt.items.length)}%` }} />
        </div>
        <div ref={cards} className="grid gap-3 sm:grid-cols-2">
          <Item title="Your checklist" number={reference} value={item} />
          <Item title="From memory" number={memory} value={recalled} />
        </div>
      </div>
      <label className="block text-sm">
        Note for review (optional)
        <textarea className={`${field} field-sizing-content max-h-44 resize-y`} rows={1} autoComplete="off" spellCheck={false}
          maxLength={noteLimit} value={attempt.note} onChange={event => update({ ...attempt, note: event.target.value })} />
      </label>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {item && recalled && (
          <>
            <button className={secondary} onClick={() => decide("recalled")}>I recalled this</button>
            <button className={secondary} onClick={() => decide("changed")}>Different or unsure</button>
          </>
        )}
        {item && (
          <button className={`${secondary} flex-col gap-0!`} onClick={() => decide("missed")}>
            Missed checklist item
            {recalled && <span className="text-xs text-text-dim">Advance only the checklist</span>}
          </button>
        )}
        {recalled && (
          <button className={`${secondary} flex-col gap-0!`} onClick={() => decide("extra")}>
            Extra recall item
            {item && <span className="text-xs text-text-dim">Advance only your recall</span>}
          </button>
        )}
      </div>
      <button className={`${quiet} mt-3`} disabled={!attempt.decisions.length} onClick={() => {
        if (!attempt.note || confirm("Discard the current note and undo the last comparison?")) update(undoDecision(attempt));
      }}>← Undo comparison</button>
    </section>
  );
}

interface SummaryProps extends Props {
  save: () => void;
  stored: boolean;
  canSave: boolean;
  retry: () => void;
  edit: () => void;
}

export function Summary({ sheet, attempt, update, save, stored, canSave, retry, edit }: SummaryProps) {
  const [focus, setFocus] = useState(true);
  const { pairs } = compare(sheet, attempt);
  const flagged = pairs.filter(pair => pair.kind !== "recalled" || pair.note);
  const rows = focus && flagged.length ? flagged : pairs;
  return (
    <section aria-label="Flow debrief">
      <h2 className="text-xl font-medium">Your self-review</h2>
      <p className="mt-2 text-sm leading-relaxed text-text-dim">
        You marked {pairs.filter(pair => pair.kind === "recalled").length} of {sheet.items.length} checklist items as recalled.
        {" "}{flagged.length ? "Review the differences and your notes with an instructor." : "Check your work with your instructor."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={primary} onClick={retry}>Practice again</button>
        <button className={secondary} disabled={!canSave || stored} onClick={save}>{stored ? "Review saved" : "Save review"}</button>
        <button className={quiet} onClick={edit}>Edit checklist</button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-text-dim">
        Saving keeps this checklist, recall and review in this browser. It replaces this round’s saved place.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <h3 className="font-medium">For review · {flagged.length}</h3>
        {flagged.length > 0 && flagged.length < pairs.length && (
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={!focus} onChange={e => setFocus(!e.target.checked)} />
            Show all comparisons
          </label>
        )}
      </div>
      <ol className="mt-3 space-y-3">
        {rows.map(pair => (
          <li key={`${pair.reference}-${pair.memory}`} className={card}>
            <p className={pair.kind === "recalled" ? "label" : kicker}>{labels[pair.kind]}</p>
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">
                <span className="mb-1 block text-xs text-text-dim">Checklist{pair.reference !== null && ` · ${pair.reference + 1}`}</span>
                {pair.reference === null ? "—" : sheet.items[pair.reference]}
              </p>
              <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">
                <span className="mb-1 block text-xs text-text-dim">Recall{pair.memory !== null && ` · ${pair.memory + 1}`}</span>
                {pair.memory === null ? "—" : attempt.items[pair.memory]}
              </p>
            </div>
            {pair.note && <p className="mt-3 border-t border-border pt-3 text-sm whitespace-pre-wrap wrap-anywhere text-accent-bright">{pair.note}</p>}
          </li>
        ))}
      </ol>
      <button className={`${quiet} mt-3`} onClick={() => update(undoDecision(attempt))}>← Undo last comparison</button>
    </section>
  );
}

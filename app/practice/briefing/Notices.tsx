import { briefingLinks } from "@/lib/briefingLinks";
import { noticeFields, type NoticeNotes } from "@/lib/practice/briefing";
import { useState } from "react";
import { action, field, panel, secondary, Source } from "./controls";

export function Notices({ sample, notes, update, back, finish }: {
  sample: boolean;
  notes: NoticeNotes;
  update(value: NoticeNotes): void;
  back(): void;
  finish(): void;
}) {
  const [missing, setMissing] = useState(false);
  return <form onSubmit={e => {
    e.preventDefault();
    const empty = noticeFields.find(f => !notes[f.id].trim());
    if (empty) {
      setMissing(true);
      e.currentTarget.querySelector<HTMLTextAreaElement>(`[name="${empty.id}"]`)?.focus();
      return;
    }
    finish();
  }}>
    <h2 className="text-xl font-medium">Check notices and restrictions</h2>
    <p className="mt-2 text-sm leading-relaxed text-text-dim">{sample
      ? "Read these fictional extracts for day 15. Compare both time windows with your route. They refer to invented places."
      : "Find the full notices for your route, alternates and return. Include IDs, time checked, effective times in UTC and gaps in coverage. An empty search does not establish that the route is clear."}</p>
    {noticeFields.map(({ id, title, question, clue }) => (
      <section key={id} className={panel + " mt-4"}>
        <h3 className="mb-2 font-medium">{title}</h3>
        {id !== "revision" && (sample
          ? <p className="mb-4 border-l-2 border-accent pl-3 text-sm leading-relaxed">{clue}</p>
          : <div className="mb-4">
            {id === "notam" ? <Source href={briefingLinks.notams}>Search FAA NOTAMs</Source>
              : <Source href={briefingLinks.tfrs}>Find FAA temporary flight restrictions</Source>}
          </div>)}
        <label className="block text-sm leading-relaxed text-text-dim">{question}
          <textarea name={id} rows={3} className={field} maxLength={2000} required value={notes[id]}
            onChange={e => update({ ...notes, [id]: e.target.value })} />
        </label>
      </section>
    ))}
    {missing && <p className="mt-3 text-sm text-accent-bright" role="alert">Record what you found or what still needs verification, then revise your plan.</p>}
    <div className="mt-5 flex flex-wrap justify-between gap-3">
      <button type="button" className={secondary} onClick={back}>← Back</button>
      <button className={action}>Review reasoning →</button>
    </div>
  </form>;
}

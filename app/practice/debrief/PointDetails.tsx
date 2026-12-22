import { coordinates, nearestLeg, stamp, type Annotation, type Leg, type Sample } from "@/lib/practice/debrief";
import { bearingLabel, distanceLabel } from "@/lib/measure";

interface Props {
  sample: Sample;
  index: number;
  legs: Leg[];
  before: string | null;
  after?: string | null;
  note?: Annotation;
  change: (note: Annotation) => void;
}

export function PointDetails({ sample, index, legs, before, after, note = { text: "", gap: false }, change }: Props) {
  const nearest = nearestLeg(sample.position, legs);
  const leg = nearest && legs[nearest.index];
  const feet = sample.elevationM === null ? null : Math.round(sample.elevationM / 0.3048);
  return (
    <section aria-label="Point details" className="min-w-0 rounded-xl border border-border-strong bg-surface p-4 text-sm">
      <div aria-live="polite" aria-atomic="true" className="space-y-2">
        <h2 className="text-lg font-medium text-[#edf3f8]">Point {index + 1}</h2>
        <p className="tnum text-sm">{stamp(sample)}</p>
        <p className="tnum text-xs text-text-dim">{coordinates(sample.position)}</p>
        <p className="tnum text-xs wrap-anywhere text-text-dim">
          GPX elevation · {feet === null ? "Unavailable" : feet.toLocaleString("en-US") + " ft · Datum unverified"}
        </p>
        {before && <p className="text-xs font-medium text-[#ffa8a5]">Gap before · {before}</p>}
        {after && <p className="text-xs font-medium text-[#ffa8a5]">Gap after · {after}</p>}
        {nearest && leg && (
          <div className="mt-4 space-y-1.5 border-t border-border pt-4">
            <h3 className="text-xs text-text-dim">Nearest planned leg · {nearest.index + 1}</h3>
            <p className="wrap-anywhere"><bdi>{leg.from.name}</bdi> → <bdi>{leg.to.name}</bdi></p>
            <p className="tnum text-xs text-text-dim">{distanceLabel(leg.miles)} · {bearingLabel(leg.course)} initial</p>
            <p className="tnum text-accent-bright">{distanceLabel(nearest.miles)} from this leg</p>
            <p className="text-xs leading-relaxed text-text-dim">Nearest by distance. The intended leg may differ, especially on a return trip.</p>
          </div>
        )}
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <label htmlFor="feedback" className="font-medium text-[#edf3f8]">Instructor feedback</label>
        <p id="feedback-hint" className="mt-1 text-xs leading-relaxed text-text-dim">What did you notice? What should you try next time?</p>
        <textarea id="feedback" value={note.text} aria-describedby="feedback-hint" autoComplete="off" spellCheck={false}
          rows={4} maxLength={1200} onChange={(event) => change({ ...note, text: event.target.value })}
          className="mt-2 block min-h-24 w-full rounded-lg border border-border-strong bg-bg px-3 py-2.5 text-base text-text sm:text-sm" />
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-2">
          <input type="checkbox" className="size-4 accent-accent-bright" checked={note.gap}
            aria-describedby="context-hint" onChange={(event) => change({ ...note, gap: event.target.checked })} />
          Flag missing context
        </label>
        <p id="context-hint" className="text-xs leading-relaxed text-text-dim">Mark a call, decision or event that the track cannot explain. This keeps the recorded line intact.</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 text-xs text-text-dim">
          <span>{note.gap || note.text.trim() ? `Attached to point ${index + 1} in this tab` : "Notes stay in this tab."}</span>
          {(note.gap || note.text) && (
            <button className="min-h-10 text-text-dim hover:text-text" onClick={() => {
              if (window.confirm(`Remove feedback and flags at point ${index + 1}?`)) change({ text: "", gap: false });
            }}>Clear note</button>
          )}
        </div>
      </div>
    </section>
  );
}

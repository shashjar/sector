import { useState } from "react";
import { stamp, type Notes, type Sample, type Track } from "@/lib/practice/debrief";
import { button } from "./FilePicker";

const pageSize = 6;

interface Props {
  samples: Sample[];
  notes: Notes;
  track: Track;
  annotated: number[];
  index: number;
  jump: (i: number) => void;
  download: () => void;
}

export function Timeline({ samples, notes, track, annotated, index, jump, download }: Props) {
  const [view, setView] = useState<"Notes" | "Gaps">("Notes");
  const [page, setPage] = useState(0);
  const entries = view === "Notes" ? annotated : track.gaps;
  const pageCount = Math.ceil(entries.length / pageSize);
  const start = Math.max(0, Math.min(page, pageCount - 1));
  const visible = entries.slice(start * pageSize, (start + 1) * pageSize);
  return (
    <section aria-label="Debrief timeline" className="rounded-xl border border-border-strong bg-surface p-[12px] text-sm @lg:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium text-[#edf3f8]">Debrief timeline</h2>
        <div role="group" aria-label="Show entries" className="flex flex-wrap gap-1">
          {(["Notes", "Gaps"] as const).map((name) => (
            <button key={name} className="min-h-10 rounded-lg px-2.5 text-text-dim hover:bg-surface-2 aria-pressed:bg-accent-wash aria-pressed:text-accent-bright"
              aria-pressed={view === name} onClick={() => { setView(name); setPage(0); }}>
              {name} ({name === "Notes" ? annotated.length : track.gaps.length})
            </button>
          ))}
        </div>
      </div>
      {!visible.length ? (
        <p className="mt-2 text-xs leading-relaxed text-text-dim">{view === "Notes"
          ? "Feedback and context flags appear here in recording order. Choose an entry to return to that point."
          : "No gaps detected by these rules. Short pauses and GPS errors can still go unnoticed."}</p>
      ) : (
        <ol className="mt-3 divide-y divide-border border-y border-border">
          {visible.map((i) => (
            <li key={i} className="min-w-0 py-2">
              {view === "Notes" ? (
                <button className="block w-full rounded-md px-2 py-2 text-left hover:bg-surface-2 aria-current:bg-accent-wash"
                  onClick={() => jump(i)} aria-current={i === index ? "step" : undefined}>
                  <span className="tnum block text-xs leading-relaxed text-accent-bright">Point {i + 1} · {stamp(samples[i])} ↗</span>
                  {notes[i]?.gap && <span className="mt-1 block text-xs font-medium text-[#ffa8a5]">Context missing</span>}
                  <span className="mt-1 line-clamp-3 whitespace-pre-wrap wrap-anywhere">{notes[i]?.text}</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-4 px-1">
                  <div>
                    <p className="text-[#ffa8a5]">{track.breaks[i]}</p>
                    <div className="tnum mt-1 text-xs leading-relaxed text-text-dim">
                      <p>{i} · {stamp(samples[i - 1])}</p>
                      <p>{i + 1} · {stamp(samples[i])}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-accent-bright">
                    <button className="min-h-10" aria-label={`Before gap at point ${i + 1}`} onClick={() => jump(i - 1)}>Before</button>
                    <button className="min-h-10" aria-label={`After gap at point ${i + 1}`} onClick={() => jump(i)}>After</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {pageCount > 1 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button className={button} disabled={!start} onClick={() => setPage(start - 1)}>Previous</button>
          <span>{start + 1} of {pageCount}</span>
          <button className={button} disabled={start + 1 >= pageCount} onClick={() => setPage(start + 1)}>Next</button>
        </div>
      )}
      {(annotated.length > 0 || track.gaps.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs leading-relaxed text-text-dim">
          <button className={button} onClick={download}>Download notes</button>
          <p className="max-w-[25rem]">Saves notes and recording gaps with their times and coordinates to a local text file. Keep it private.</p>
        </div>
      )}
    </section>
  );
}

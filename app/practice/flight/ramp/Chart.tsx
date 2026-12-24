import { useState } from "react";
import { Diagram } from "@/app/practice/taxi/Diagram";
import { EditControls, Routes } from "@/app/practice/taxi/controls";
import type { Attempt, TraceProps } from "@/lib/practice/taxi";
import { planningField, type Revision } from "@/lib/practice/flight/rampPhase";
import { clock } from "../FlightRoom";
import { Overhead } from "../ground-route/Overhead";
import { interruptedSince } from "./cue";
import { HandlingNote, type Controls } from "./TaxiBar";

const empty: Attempt = [];
const start: Record<Revision, string> = {
  G1: "West ramp", G2: "West ramp", G3: "Alpha west of 18", charlieStop: "the Charlie junction",
};
const button = "min-h-[44px] rounded-md bg-accent-bright px-3 text-sm font-medium text-bg disabled:opacity-50";
const help = "text-sm leading-relaxed text-text-dim";

function Drawing({ controls, revision }: { controls: Controls; revision: Revision }) {
  const { seat, input, send } = controls;
  const gap = interruptedSince(seat);
  const [drafts, revise] = useState<Partial<Record<Revision, Attempt>>>({});
  const saved = seat.briefs.findLast(b => b.revision === revision);
  const attempt = drafts[revision] ?? saved?.attempt ?? empty;
  const set = (line: Attempt) => revise({ ...drafts, [revision]: line });
  const trace: TraceProps = {
    field: planningField(revision), attempt, phase: "edit", append: action => set([...attempt, action]),
  };
  const limit = seat.briefs.length >= 32;
  const marked = attempt.at(-1)?.kind === "stop";
  const changed = !saved || saved.attempt.length !== attempt.length ||
    saved.attempt.some((action, i) => {
      const next = attempt[i];
      return action.kind === "stop" ? next.kind !== "stop" || next.at !== action.at
        : next.kind !== "trace" || next.edge !== action.edge;
    });
  function save() {
    const sketch = { kind: "sketch", turn: seat.ground.turn, attempt } as const;
    if (input) input.enqueue(sketch);
    else send(sketch);
  }
  return (
    <section aria-label="Pencil route" className="space-y-3">
      {gap ? <div className="space-y-1 border-l-2 border-[#e2b36b] pl-3 text-sm leading-5">
        <h3 className="font-medium text-[#ffda99]">Incomplete call on Ground · {clock(gap.tick)}</h3>
        <p>{[gap.notice, gap.text].filter(Boolean).join(" · ")}</p>
        <p>Treat the earlier route as unconfirmed. Check Radio and ask for a repeat if unsure.</p>
        <details key={gap.tick}>
          <summary className="min-h-11 cursor-pointer py-3 text-text-dim">Earlier instruction · History only</summary>
          <p className="text-text-dim">{seat.cue?.words}</p>
        </details>
      </div> : <div className="border-l-2 border-[#85dbe5] pl-3">
        <h3 className="text-sm font-medium text-[#acf2ff]">Last full instruction heard</h3>
        <p className="mt-1">{seat.cue?.words}</p>
        <p className="mt-1 text-xs text-text-dim">Earlier words can be superseded. Check for changes on Radio.</p>
      </div>}
      {seat.notes.at(-1) && <p className="whitespace-pre-wrap font-mono text-sm">{seat.notes.at(-1)!.text}</p>}
      <p className={help}>{gap && "Earlier route · "}Draw from {start[revision]}. The dot follows your pencil. Mark the stop before you save.</p>
      <Diagram {...trace} pencil />
      <EditControls key={revision} {...trace} pencil undo={() => set(attempt.slice(0, -1))} reset={() => set([])} />
      <div className="flex flex-wrap items-center gap-2">
        <button className={button} disabled={!marked || !changed || limit || controls.submitting || seat.phase === "suspended"}
          onClick={save}>{input ? "Save my sketch" : "Save and resume"}</button>
        <span role="status" className={help}>{limit ? "Sketchbook full" : saved && !changed ? "Saved · " + clock(saved.tick)
          : marked ? "Unsaved" : "No stop marked"}</span>
      </div>
      <Routes {...trace} />
      {seat.briefs.length > 0 && <details>
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-text-dim">Saved drawings · {seat.briefs.length}</summary>
        {seat.briefs.toReversed().map((brief, i) => <div key={i} className="border-t border-border pt-2">
          <p className="text-xs text-text-dim">From {start[brief.revision]} · {clock(brief.tick)}</p>
          <Routes field={planningField(brief.revision)} phase="edit" attempt={brief.attempt} append={() => {}} />
        </div>)}
      </details>}
    </section>
  );
}

export function Chart({ controls }: { controls: Controls }) {
  const { seat } = controls;
  return (
    <section aria-label="Taxi diagram" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-text-dim">
        <h2 className="text-sm font-semibold text-text">Aircraft position</h2>
        <span>North up · 10 m grid</span>
      </div>
      <Overhead aircraft={seat.surface} />
      <HandlingNote />
      {seat.cue ? <Drawing controls={controls} revision={seat.cue.revision} /> :
        <p className={help}>A route can be drawn after hearing a complete taxi instruction. Radio carries your copy and calls.</p>}
    </section>
  );
}

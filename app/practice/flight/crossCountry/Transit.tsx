import { useLayoutEffect, useRef, useState } from "react";
import type { CrossCommand, CrossView } from "@/lib/practice/flight/crossCountry";
import { routes, sites, type Destination, type Fix } from "@/lib/practice/flight/crossCountry/navigation";
import { field, key, primary } from "../../avionics/styles";
import { clock, type FlightControls } from "../FlightRoom";
import { keepFieldVisible } from "../Ground";
import { ClockButton } from "../room/Clock";
import { airports, arrivalArea } from "./Chart";

type Trip = CrossView["trip"];
type Controls = FlightControls<Extract<CrossView, { stage: "transit" }>, CrossCommand>;
const actions = {
  position: "Estimate position", mark: "Mark checkpoint", heading: "Heading assist", divert: "Divert to Copper Lake",
};
type Action = keyof typeof actions;
const span = "flex flex-wrap gap-1.5";
const choice = key + " min-w-fit flex-1";

export function PastPlan({ trip }: { trip: Trip }) {
  const { estimates, marks, copies, decision, brief } = trip;
  return <details className="border-t border-border text-sm leading-5 wrap-anywhere">
    <summary className="min-h-11 cursor-pointer py-3 text-[#acf2ff]">Cruise record · Your entries</summary>
    <div className="space-y-2 pb-2">
      {brief && <p className="whitespace-pre-wrap">{brief}</p>}
      {decision && <p className="whitespace-pre-wrap">{clock(decision.tick)} · Divert to Copper Lake · {decision.reason}</p>}
      {!estimates.length && !marks.length && <p className="text-text-dim">No estimates or sightings recorded.</p>}
      {estimates.map((e, i) => <p key={i}>{clock(e.tick)} · {sites[e.fix].name} · Estimated at ({e.eastNm}, {e.northNm}) NM · {e.minutes} min, {e.fuelL} L to go</p>)}
      {marks.map((m, i) => <p key={i}>{clock(m.tick)} · {sites[m.fix].name} · {m.seen ? "Marked in sight" : "Not seen"}</p>)}
      {!!copies.length && <h3 className="pt-1 font-medium">En route copies · History only</h3>}
      {copies.map((c, i) => <p key={i} className="whitespace-pre-wrap border-l-2 border-border-strong pl-2">
        {clock(c.tick)} · {airports[c.destination]} · {Object.values(c.notes).filter(Boolean).join(" · ")}
        {c.reportId === null && " · No complete broadcast linked"}
      </p>)}
    </div>
  </details>;
}

const empty = { east: "", north: "", minutes: "", liters: "", magnetic: "", reason: "" };
type Numbers = Exclude<keyof typeof empty, "reason">;
function decimal(text: string) {
  const value = text.trim().replace("−", "-").replace(",", ".");
  return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) ? Number(value) : NaN;
}

function PickFix({ destination, value, pick }: { destination: Destination; value: Fix; pick: (value: Fix) => void }) {
  return <label className="grid gap-1">Checkpoint
    <select className={field} value={value} onChange={e => pick(e.currentTarget.value as Fix)}>
      {routes[destination].map(f => <option key={f} value={f}>{sites[f].name}</option>)}
    </select>
  </label>;
}

export function TransitCard({ controls, handoff }: { controls: Controls; handoff: string | null }) {
  const { seat: { trip, seat }, editing, edit, send, cancel, submitting, running } = controls;
  const { destination, estimates, marks } = trip;
  const [action, choose] = useState<Action>("position");
  const [fix, pick] = useState<Fix>(routes[destination][0]);
  const [draft, change] = useState(empty);
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const editor = form.current;
    if (editing && editor) {
      editor.querySelector<HTMLElement>("input,select,textarea")?.focus();
      return keepFieldVisible(editor);
    }
    if (!editing && trigger.current && !submitting) {
      if (document.activeElement === document.body) trigger.current.focus();
      trigger.current = null;
    }
  }, [editing, submitting]);
  function numeric(name: Numbers, label: string, direction?: string) {
    const value = draft[name];
    const negative = /^[-−]/.test(value);
    return <div className="min-w-0">
      <label className="block">{label}
        <input type="text" inputMode="decimal" autoComplete="off" value={value} maxLength={12}
          className={field + " mt-1 block tabular-nums"}
          onChange={e => change({ ...draft, [name]: e.currentTarget.value })} />
      </label>
      {direction && <button className={key + " mt-1 w-full"} type="button" aria-pressed={negative}
        onClick={() => change({ ...draft, [name]: negative ? value.slice(1) : "-" + value })}>
        {direction} (−)
      </button>}
    </div>;
  }
  const magnetic = decimal(draft.magnetic);
  const eastNm = decimal(draft.east), northNm = decimal(draft.north);
  const minutes = decimal(draft.minutes), fuelL = decimal(draft.liters);
  const valid = action === "heading" ? magnetic >= 0 && magnetic <= 360
    : action === "divert" ? !!draft.reason.trim()
    : action === "position" && Math.abs(eastNm) <= 100 && Math.abs(northNm) <= 100
      && minutes >= 0 && minutes <= 120 && fuelL >= 0 && fuelL <= 100;
  function commit() {
    if (action === "divert") send({ kind: "divert", reason: draft.reason.trim() });
    if (action === "heading") send({ kind: "course", magnetic });
    if (action === "position") send({ kind: "estimate", fix, eastNm, northNm, minutes, fuelL });
  }
  function button(id: Action, disabled = false) {
    return <button type="button" className={choice} disabled={disabled || submitting} onClick={e => {
      trigger.current = e.currentTarget;
      choose(id);
      edit();
    }}>{actions[id]}</button>;
  }
  const estimate = estimates.findLast(e => routes[destination].some(id => id === e.fix));
  const mark = marks.findLast(m => routes[destination].some(id => id === m.fix));
  return <div className="space-y-3 text-sm leading-5 wrap-anywhere">
    {editing && <form className="space-y-3 rounded-lg bg-surface p-3" autoComplete="off" ref={form}
      onKeyDown={e => { if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.preventDefault(); cancel(); } }}
      onSubmit={e => { e.preventDefault(); if (valid && !submitting) commit(); }}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="font-medium">{actions[action]}</h3>
        <button type="button" className={key} onClick={cancel}>Cancel</button>
      </div>
      <p className="text-xs text-text-dim">Paused at {clock(controls.tick)} · {airports[destination]}</p>
      {(action === "position" || action === "mark") && <PickFix destination={destination} value={fix} pick={pick} />}
      {action === "position" && <>
        <p>Where are you now relative to Alder Bend? Use negative values for west or south.</p>
        <div className="grid grid-cols-2 gap-2">
          {numeric("east", "East NM", "West")}{numeric("north", "North NM", "South")}
        </div>
        <p>From here to {sites[fix].name}</p>
        <div className="grid grid-cols-2 gap-2">
          {numeric("minutes", "Minutes to go")}{numeric("liters", "Fuel to use L")}
        </div>
        <p className="text-xs text-text-dim">Within ±100 NM on each axis · 0–120 min · 0–100 L. Check all four values when revising.</p>
      </>}
      {action === "heading" && <>
        {numeric("magnetic", "Magnetic heading")}
        <p>0–360° magnetic. A simulated pilot turns toward this heading and targets 3,000 ft MSL and 87 kt. Allow for the turn. The pilot won’t navigate for you.</p>
      </>}
      {action === "divert" && <>
        <p>Keep your present course and saved pages. This retires the Alder handoff and closes any unsent draft. You’ll need to call Center, fly the turn and recheck time and fuel.</p>
        <label className="block">Reason for diversion
          <textarea value={draft.reason} rows={3} className={field + " mt-1 block py-2"} maxLength={320}
            onChange={e => change({ ...draft, reason: e.currentTarget.value })} spellCheck={false} />
        </label>
        <p className="text-xs text-text-dim">One change of destination per try. You can stop and retry.</p>
      </>}
      {action === "mark" ? <>
        <p>Record your observation. Marking a point doesn’t report it to Tower.</p>
        <div className={span}>{[true, false].map(seen => <button className={choice} type="button" disabled={submitting}
          key={String(seen)} onClick={() => send({ kind: "checkpoint", fix, seen })}>{seen ? "In sight" : "Not seen"}</button>)}</div>
      </> : <button className={primary + " w-full"} disabled={submitting || !valid}>
        {action === "heading" ? "Set and resume" : "Save and resume"}
      </button>}
    </form>}
    <section hidden={editing} aria-label="Cruise plan" className="space-y-3">
      <div>
        <p className="label">Destination</p>
        <h2 className="mt-1 text-lg font-medium">{airports[destination]}</h2>
        <p className="text-[#acf2ff]">{routes[destination].map(f => sites[f].name).join(" → ")}</p>
      </div>
      {handoff
        ? <p>Allow for the westbound travel during your calls. Recalculate from your estimate.</p>
        : <p className="text-text-dim">Estimate from time, heading and the view. Use Chart for courses. Allow for the turn.</p>}
      <fieldset className="space-y-2" disabled={!!seat.limitation}>
        <div className={span}>{button("position", estimates.length >= 24)}{button("mark", marks.length >= 24)}</div>
        {estimates.length >= 24 && <p>Estimate pages full.</p>}
        {marks.length >= 24 && <p>Checkpoint pages full.</p>}
        {estimate && <p>{clock(estimate.tick)} · Your estimate ({estimate.eastNm}, {estimate.northNm}) · {estimate.minutes} min and {estimate.fuelL} L to {sites[estimate.fix].name}</p>}
        {mark && <p>{clock(mark.tick)} · {sites[mark.fix].name} · {mark.seen ? "Marked in sight" : "Not seen"}</p>}
        <div className={span}>{button("heading")}{destination === "alder" && !trip.decision && button("divert")}</div>
        {trip.decision && <p className="text-[#f3c580]">Diversion · {clock(trip.decision.tick)}. Use a fresh Center handoff and Copper Lake ATIS. GPS still supports Dam–Quarry only.</p>}
        <div className="space-y-2 border-t border-border pt-3">
          <p>{handoff ?? "Read back Center’s handoff, then tune Tower."} Release heading assistance just before beginning arrival.</p>
          <p>{arrivalArea[destination]}</p>
          <ClockButton className={primary + " w-full"} disabled={submitting}
            onClick={() => send({ kind: "arrival" })}>{running ? "Begin arrival" : "Begin arrival and resume"}</ClockButton>
          <p className="text-xs text-text-dim">Finish estimates and marks now. Arrival closes these tools and unsent drafts. Saved entries stay on Card.</p>
        </div>
      </fieldset>
      <PastPlan trip={trip} />
    </section>
  </div>;
}

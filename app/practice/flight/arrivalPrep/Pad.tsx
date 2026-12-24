import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { atis, blank, items, labels, noteLimit, type Draft, type Note } from "@/lib/practice/flight/arrivalPrep";
import { exactClock as clock } from "../FlightRoom";
import type { Controls } from "./Workspace";

export const primary = "min-h-11 rounded-md bg-accent-bright px-3 py-2 text-sm font-semibold text-bg disabled:opacity-50";
export const button = "min-h-11 min-w-11 rounded-md border border-border-strong px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-50";
export const box = "mt-1 block min-h-11 w-full min-w-0 rounded border border-border-strong bg-bg px-2 py-1 text-base text-text";

export function Record({ note, children }: { note: Note; children?: ReactNode }) {
  return <div className="flex flex-col gap-2 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-baseline justify-between gap-1">
      <span className="font-medium">{note.deferred ? "Deferred" : "Saved"} · {clock(note.tick)}</span>
      <span className="font-mono text-xs text-[#a8f4fb]">{note.plan === "wait" ? "Reconsider" : note.plan ? "Plan " + note.plan : "Plan open"}</span>
    </div>
    <dl className={"grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-px overflow-hidden rounded-md border border-border bg-border"
      + (children ? " max-lg:order-last" : "")}>
      {items.map(k => <div key={k} className="bg-surface px-2 py-1">
        <dt className="text-xs text-text-dim">{labels[k]}</dt>
        <dd className="whitespace-pre-wrap font-mono text-[#e2edf4]">{note.values[k].trim() ? note.values[k] : "—"}</dd>
      </div>)}
    </dl>
    {note.reason.trim() && <p className="whitespace-pre-wrap text-text-dim">{note.reason}</p>}
    {children}
  </div>;
}

export function Pad({ seat, editing, submitting, send, edit, cancel }: Controls) {
  const { notes, firstTower, stop } = seat;
  const saved = notes.at(-1);
  const plan = saved?.plan === "wait" ? null : saved?.plan || "27";
  const runway = seat.captions.findLast(c => c.channelKHz === atis && !c.notice && c.text.startsWith("Runway "));
  const [draft, change] = useState<{ version: number; copy: Draft }>();
  const pending = draft && draft.version === notes.length ? draft.copy : null;
  const copy = pending ?? saved ?? blank;
  const first = useRef<HTMLInputElement>(null);
  const page = useRef<HTMLElement>(null);
  const open = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  useLayoutEffect(() => {
    if (editing) {
      restore.current = true;
      first.current?.focus();
    } else if (restore.current && !submitting) {
      restore.current = false;
      if (document.activeElement === document.body) open.current?.focus({ preventScroll: true });
      // A long form may have scrolled the pane down to its last row.
      page.current?.scrollIntoView({ block: "start" });
      open.current?.scrollIntoView({ block: "nearest" });
    }
  }, [editing, submitting]);
  function update(copy: Draft) { change({ version: notes.length, copy }); }
  function submit(deferred: boolean) { send({ kind: "copy", draft: copy, deferred, version: notes.length }); }
  const full = notes.length >= noteLimit;

  if (editing) return <form autoComplete="off" className="space-y-3 text-sm"
    onSubmit={e => e.preventDefault()} onKeyDown={e => {
      if (e.key === "Escape" && !e.nativeEvent.isComposing) cancel();
    }}>
    <div className="flex flex-wrap items-center justify-between">
      <h2 className="font-medium">Your copy · Paused</h2>
      <button type="button" className="min-h-11 underline" onClick={cancel}>Keep draft</button>
    </div>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
      {items.map(k => <label key={k} className={"min-w-0 text-xs text-text-dim" + (k === "notice" ? " col-span-full" : "")}>
        {labels[k]}
        <input ref={k === "field" ? first : undefined} className={box} value={copy.values[k]} autoCorrect="off"
          spellCheck={false} maxLength={80} onChange={e => update({ ...copy, values: { ...copy.values, [k]: e.target.value } })} />
      </label>)}
    </div>
    <label className="block text-text-dim">Tentative arrival
      <select className={box} value={copy.plan} onChange={e => update({ ...copy, plan: e.target.value as Draft["plan"] })}>
        <option value="">Still open</option>
        <option value="27">Plan for 27</option>
        <option value="18">Plan for 18</option>
        <option value="wait">Reconsider the arrival</option>
      </select>
    </label>
    <label className="block text-text-dim">What takes priority? <span className="text-xs">Optional</span>
      <textarea rows={2} className={box} maxLength={240} value={copy.reason}
        onChange={e => update({ ...copy, reason: e.target.value })} />
    </label>
    <p className="text-xs text-text-dim">Leave unknowns blank. Either action records this page and resumes the flight.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} onClick={() => submit(false)}>Save and resume</button>
      <button type="button" className={button} onClick={() => submit(true)}>Defer and resume</button>
    </div>
  </form>;

  const actions = <>
    {pending && !submitting && <p className="text-accent-bright">Draft kept here. Only saved pages go to review.</p>}
    {full ? <p role="status">Notebook full · {notes.length} pages saved</p> :
      !firstTower && !stop && <div className="flex flex-wrap gap-2">
        <button ref={open} className={primary} disabled={submitting} onClick={edit}>
          {pending ? "Resume draft" : saved ? "Continue copy" : "Write copy"}</button>
        {saved && !pending && <button className={button} disabled={submitting} onClick={() => { update(blank); edit(); }}>New page</button>}
      </div>}
  </>;
  return <section ref={page} className="space-y-3 text-sm" aria-label="Destination copy">
    <h2 className={"text-lg font-medium tracking-tight" + (saved ? " max-lg:sr-only" : "")}>Your ATIS copy</h2>
    {plan && runway && runway.text !== "Runway " + plan + "." &&
      <p className="rounded-md border border-[#8d6d39] bg-[#2a2215] p-2 text-[#ffda99]">
        Heard at {clock(runway.tick)} · {runway.text} Revisit the tentative {plan} arrival.
      </p>}
    {saved ? <Record note={saved}>{actions}</Record> : <>
      <p className="text-text-dim">No saved copy. Write what reached you, leave gaps or set this aside. Your plan is tentative.</p>
      {actions}
    </>}
    <p className="text-xs text-text-dim">Only your writing carries forward. Each saved page stays in review. ATIS can change the plan but grants no authority.</p>
    {notes.length > 1 && <details>
      <summary className="min-h-11 cursor-pointer py-3 text-text-dim">Earlier pages · {notes.length - 1}</summary>
      {notes.slice(0, -1).toReversed().map(n => <div key={n.tick} className="my-3"><Record note={n} /></div>)}
    </details>}
  </section>;
}

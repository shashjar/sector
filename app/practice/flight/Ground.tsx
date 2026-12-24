"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { fields } from "@/lib/practice/atis";
import { mhz } from "@/lib/practice/avionics";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import { MAX_CALL_LENGTH } from "@/lib/practice/flight/calls";
import type { ComRoute } from "@/lib/practice/flight/com";
import { copyFields, noteLimit, type GroundCommand, type GroundNotes, type GroundSeat } from "@/lib/practice/flight/ground";
import { clock, type FlightControls } from "./FlightRoom";

type EditorSeat = Omit<GroundSeat, "attempts" | "matched"> & { matched?: boolean };
type Controls = Pick<FlightControls<EditorSeat, GroundCommand>,
  "seat" | "editing" | "submitting" | "edit" | "cancel" | "resume" | "send">;
type Editor = Controls & { disabled?: boolean; finished?: boolean; secondaryAction?: boolean };
const primary = "min-h-[44px] cursor-pointer rounded-md bg-accent-bright px-3 py-2 text-sm font-semibold text-bg hover:bg-[#ffcd68] disabled:cursor-default disabled:opacity-60";
const secondary = "min-h-[44px] cursor-pointer rounded-md border border-border-strong px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:cursor-default disabled:opacity-60";
const input = "mt-1 block min-h-[44px] w-full min-w-0 rounded-md border border-border-strong bg-bg p-2 text-base text-[#edf3f8]";
const locations = { park: "West ramp", west: "Alpha west of 18", clear: "Alpha clear of 18", east: "Alpha at Charlie", c: "Charlie", b: "Bravo", between: "Between reporting points" };
const who = { atis: "ATIS", pilot: "You", ground: "Ground", gap: "Radio" };
const empty: GroundNotes = { code: "", time: "", wind: "", altimeter: "", runway: "", notice: "" };
const shortLabels = { code: "ATIS", time: "UTC", wind: "Wind", altimeter: "Alt", runway: "Rwy", notice: "Note" };
const labels = { ...fields, code: "Information", runway: "Runway", notice: "Notice" };

// A repeat creates a new transmission. Compare the complete words heard,
// never an unreceived issue or a truncated repeat.
function heardNewer(seat: EditorSeat, source?: number | null) {
  if (source == null) return false;
  const latest = seat.journal.findLast(line => line.source === "atis" && !line.partial);
  return !!latest && latest.text !== seat.journal.find(line => line.id === source)?.text;
}

function escape(event: KeyboardEvent, cancel: () => void) {
  if (event.key === "Escape" && !event.nativeEvent.isComposing) {
    event.preventDefault();
    cancel();
  }
}

// Browser zoom and larger text can reflow an open editor without resizing
// the viewport. Start with the label, but give the focused field priority
// when the touch keyboard leaves too little room for the entire form.
export function keepFieldVisible(editor: HTMLFormElement) {
  function fit() {
    const active = document.activeElement;
    if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) || !editor.contains(active)) return;
    editor.scrollIntoView({ block: "nearest" });
    // Include explicit labels, such as Your call above the transmitter.
    // Scroll the field last so it stays visible on the shortest screens.
    active.labels?.[0]?.scrollIntoView({ block: "nearest" });
    active.scrollIntoView({ block: "nearest" });
  }
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(editor);
  // The phone keyboard can resize the kneeboard's scrolling pane without
  // changing this form. Recheck after the pane has its final dimensions.
  for (let node = editor.parentElement; node; node = node.parentElement) {
    if (["auto", "scroll"].includes(getComputedStyle(node).overflowY)) observer.observe(node);
  }
  window.visualViewport?.addEventListener("resize", fit);
  return () => {
    window.visualViewport?.removeEventListener("resize", fit);
    observer.disconnect();
  };
}

function useEditor(editing: boolean, busy: boolean) {
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const restore = useRef(false);
  useLayoutEffect(() => {
    if (!editing) {
      if (restore.current && !busy) {
        restore.current = false;
        if (document.activeElement === document.body) {
          trigger.current?.focus({ preventScroll: true });
          trigger.current?.scrollIntoView({ block: "nearest" });
        }
      }
      return;
    }
    restore.current = true;
    const editor = form.current!;
    editor.querySelector<HTMLInputElement | HTMLTextAreaElement>("input,textarea")?.focus();
    return keepFieldVisible(editor);
  }, [editing, busy]);
  return { trigger, form };
}

export function AtisCopy({ seat, edit, editing, send, submitting, cancel, resume, disabled, finished, secondaryAction }: Editor) {
  const { copies, reportId } = seat;
  const saved = copies.at(-1);
  const [draft, setDraft] = useState<{ after: number; notes: GroundNotes; reportId: number | null } | null>(null);
  const current = draft?.after === copies.length ? draft : null;
  const notes = current?.notes ?? empty;
  const { trigger, form } = useEditor(editing, submitting);
  const older = heardNewer(seat, editing ? current?.reportId : saved?.reportId);
  return (
    <section aria-label="ATIS notes" className="@container min-w-0 bg-surface p-[12px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="font-medium text-[#edf3f8]">ATIS notes</h3>
        {editing ? <button type="button" className={secondary} onClick={cancel}>Cancel</button>
          : saved && <p className="font-mono text-xs text-text-dim">Copy {copies.length} · {clock(saved.tick)}</p>}
      </div>
      {editing ? (
        <form ref={form} autoComplete="off" onKeyDown={event => escape(event, cancel)}
          onSubmit={event => {
            event.preventDefault();
            if (current) send({ kind: "copy", turn: seat.turn, notes, reportId: current.reportId });
          }}>
          <div className="my-3 grid gap-2 @min-[15rem]:grid-cols-2">
            {copyFields.map(key => (
              <label key={key} className="grid min-w-0 scroll-my-[6px] content-end text-sm text-text-dim"
                onFocus={event => event.currentTarget.scrollIntoView({ block: "nearest" })}>{labels[key]}
                <input className={input} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  maxLength={noteLimit} value={notes[key]} onChange={event => setDraft({
                    after: copies.length, reportId: current ? current.reportId : reportId, notes: { ...notes, [key]: event.target.value },
                  })} />
              </label>
            ))}
          </div>
          {older && <p className="mb-2 text-sm text-accent-bright">This draft started before the latest radio update.</p>}
          <div className="grid gap-2 @min-[15rem]:grid-cols-2">
            <button className={primary} disabled={submitting || !copyFields.some(key => notes[key].trim())}>Save and resume</button>
            <button type="button" className={secondary} onClick={() => { setDraft(null); resume(); }}>Discard and resume</button>
          </div>
        </form>
      ) : (
        <>
          {saved ? (
            <dl className="my-3 grid gap-3 @min-[15rem]:grid-cols-2">
              {copyFields.map(key => (
                <div key={key} className="min-w-0">
                  <dt className="text-xs text-text-dim">{labels[key]}</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap font-mono text-sm text-[#edf3f8] wrap-anywhere">{saved.notes[key] || "—"}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="my-2 text-sm text-text-dim">{finished ? "No saved copy." : "Copy the report in your own shorthand."}</p>}
          {saved?.reportId === null && <p className="mb-2 text-sm text-text-dim">No complete broadcast linked.</p>}
          {saved && older && <p className="mb-2 text-sm text-accent-bright">You heard a newer ATIS after this copy.</p>}
          {!finished && <button ref={trigger} className={saved || secondaryAction ? secondary : primary} disabled={disabled || submitting || seat.ended}
            onClick={() => {
              if (!current) setDraft({ after: copies.length, notes: empty, reportId });
              edit();
            }}>{current ? "Continue draft" : saved ? "New copy" : "Write ATIS notes"}</button>}
        </>
      )}
    </section>
  );
}

export function GroundDialogue(props: Editor) {
  const log = useRef<HTMLDivElement>(null);
  const { journal } = props.seat;
  useLayoutEffect(() => {
    const calls = log.current!;
    calls.scrollTop = calls.scrollHeight;
    // Keep the final words in view when the keyboard opens. A pilot
    // scrolling back through previous calls keeps that reading position.
    let height = calls.clientHeight;
    let end = calls.scrollHeight;
    const observer = new ResizeObserver(() => {
      if (calls.scrollTop + height >= end - 1) calls.scrollTop = calls.scrollHeight;
      height = calls.clientHeight;
      end = calls.scrollHeight;
    });
    observer.observe(calls);
    return () => observer.disconnect();
  }, [journal.length]);

  return (
    <section aria-label="Radio exchange" className="min-w-0 bg-surface">
      <div ref={log} tabIndex={journal.length ? 0 : -1} role="log" aria-label="Radio calls"
        className="max-h-[max(10rem,34dvh)] overflow-y-auto px-[12px]">
        {!journal.length && <p className="py-4 text-sm text-text-dim">No calls received.</p>}
        {journal.map(line => (
          <div key={line.id} className="border-b border-border py-3 last:border-0">
            <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-xs text-text-dim">
              <span className={line.source === "pilot" ? "font-medium" : "font-medium text-[#b9f4f2]"}>{who[line.source]}</span>
              <span className="font-mono">{mhz(line.channelKHz)} MHz</span>
              {line.partial && <span className="text-accent-bright">Partial</span>}
              <span className="ml-auto font-mono">{clock(line.tick)}</span>
            </div>
            <p className={"whitespace-pre-wrap wrap-anywhere " + (line.source === "pilot" ? "text-sm" : "text-[#edf3f8]")}>{line.text}</p>
          </div>
        ))}
      </div>
      <CallEditor {...props} />
    </section>
  );
}

export function CallEditor({ seat, editing, edit, cancel, resume, send, submitting, disabled, finished, secondaryAction, transmitter, tick, received }:
  Editor & { transmitter?: string; tick?: number; received?: { label: string; text: string } }) {
  const { journal, turn } = seat;
  const saved = seat.copies.at(-1);
  const after = journal.findLast(line => line.source === "pilot")?.id;
  const [draft, setDraft] = useState<{ after?: number; turn: GroundSeat["turn"]; tick?: number; text: string } | null>(null);
  const text = draft && draft.after === after ? draft.text : "";
  // In the timed lesson an old draft needs the same check after any elapsed
  // time. A changed ticket alone could betray a completely missed reply.
  const stale = !!text && (draft?.tick !== tick || draft?.turn !== turn);
  // A pause can discard a queued call before its first tick. Only a pilot
  // journal entry retires the draft. Resume alone never queues it again.
  const unsentId = useId();
  const transmitterId = useId();
  const unsent = !!text.trim() && !submitting && !seat.busy;
  const { trigger, form } = useEditor(editing, submitting || seat.busy);
  if (finished) return text.trim() ? (
    <div className="border-t border-border px-3 py-2 text-sm">
      <p role="status" className="text-accent-bright">Draft not sent</p>
      <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{text}</p>
    </div>
  ) : null;
  return (
    <div className="border-t border-border px-[12px] py-[10px]">
      {seat.notice && <p role="status" className="mb-2 text-sm text-accent-bright">{seat.notice}</p>}
      {editing ? (
        <form ref={form} autoComplete="off" onKeyDown={event => escape(event, cancel)} onSubmit={event => {
          event.preventDefault();
          if (text.trim() && !stale) send({ kind: "call", turn, text });
        }}>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <div>
              <label htmlFor="ground-call" className="text-sm font-medium">Your call</label>
              {transmitter && <p id={transmitterId} className="font-mono text-xs text-[#b9f4f2]">{transmitter}</p>}
            </div>
            <button type="button" className={secondary + " py-[4px]!"} onClick={cancel}>Cancel</button>
          </div>
          {received ? (
            <div role="group" aria-label={received.label} tabIndex={0}
              className="my-1 max-h-[5rem] overflow-y-auto rounded bg-bg px-2 py-1 text-sm wrap-anywhere">
              <span className="mr-2 font-mono text-xs text-[#b9f4f2]">{received.label}</span>
              {received.text}
            </div>
          ) : saved && (
            <div role="group" aria-label="Your saved ATIS notes" tabIndex={0}
              className="my-1 flex max-h-[5rem] flex-wrap gap-x-3 overflow-y-auto rounded bg-bg px-2 py-1 text-xs wrap-anywhere @min-[43rem]:hidden">
              {heardNewer(seat, saved.reportId) && <span className="text-accent-bright">Older copy</span>}
              {copyFields.map(key => (
                <span key={key} className="min-w-0">
                  <span className="text-text-dim">{shortLabels[key]} </span>
                  <span className="whitespace-pre-wrap font-mono text-[#edf3f8]">{saved.notes[key] || "—"}</span>
                </span>
              ))}
            </div>
          )}
          <textarea id="ground-call" aria-describedby={transmitter ? transmitterId : undefined}
            className={input} rows={2} maxLength={MAX_CALL_LENGTH} value={text}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
            onChange={event => setDraft({ after, turn, tick, text: event.target.value })} />
          {stale && (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
              <p role="status" className="flex-1 basis-40 text-sm text-accent-bright">Check the latest call and transmitter. Edit or confirm your draft.</p>
              <button type="button" className={secondary} onClick={() => {
                // Reattach exactly these words to the current turn. Confirmation
                // cannot transmit anything or resume the simulation.
                setDraft({ after, turn, tick, text });
                form.current?.querySelector("textarea")?.focus();
              }}>Keep wording</button>
            </div>
          )}
          <div className="mt-2 grid gap-2 @min-[15rem]:grid-cols-2">
            <button className={primary} disabled={stale || !text.trim() || submitting}>Send and resume</button>
            <button type="button" className={secondary} onClick={() => { setDraft(null); resume(); }}>Discard and resume</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {unsent && <p id={unsentId} role="status" className="w-full text-sm text-accent-bright">
            Unsent draft. Resuming won’t send it.
          </p>}
          <button ref={trigger} aria-describedby={unsent ? unsentId : undefined}
            className={!secondaryAction && (seat.copies.length || after) ? primary : secondary}
            disabled={disabled || submitting || seat.busy || seat.ended} onClick={edit}>
            {text ? "Continue call" : "Your call"}
          </button>
          {transmitter && <span className="font-mono text-xs text-[#b9f4f2] @min-[43rem]:hidden">{transmitter}</span>}
          {seat.matched && <p role="status" className="text-sm text-[#b9f4f2]">Readback matches this script</p>}
        </div>
      )}
    </div>
  );
}

export function Ground({ transmit, activity, ...props }: Controls & { transmit: ComRoute["transmit"]; activity?: string }) {
  const [editor, setEditor] = useState<"copy" | "call">("call");
  function controls(name: typeof editor) {
    return { ...props, editing: props.editing && editor === name, disabled: props.editing && editor !== name,
      edit: () => { setEditor(name); props.edit(); } };
  }

  return (
    <section className="@container min-w-0 self-start overflow-clip rounded-lg border border-border-strong bg-surface" aria-label="Alder Bend">
      <div className="flex flex-wrap items-end justify-between gap-2 rounded-t-lg border-b border-border-strong bg-surface-2 p-[12px]">
        <div>
          <p className="text-xs text-accent-bright">Simulation · Fictional field</p>
          <h2 className="mt-1 font-medium text-[#edf3f8]">{services.ground.station}</h2>
          <p className="text-sm text-text-dim">Skyhawk N734KT · {locations[props.seat.position]}</p>
        </div>
        <div>
          <p className="font-mono text-sm text-[#b9f4f2]">
            {transmit ? "COM " + transmit.com + " · TX " + mhz(transmit.channelKHz) + " MHz" : "No transmitter"}
          </p>
          <p className="text-xs text-text-dim">{activity ?? (props.seat.busy ? "Call pending" : "Channel idle")}</p>
        </div>
      </div>
      <div className="grid gap-px bg-border-strong @min-[43rem]:grid-cols-[minmax(0,1.6fr)_minmax(17rem,1fr)]">
        <GroundDialogue {...controls("call")} />
        <AtisCopy {...controls("copy")} />
      </div>
      {props.seat.ended && <p role="status" className="p-3 text-sm text-accent-bright">This attempt is full. Stop to review or try again.</p>}
    </section>
  );
}

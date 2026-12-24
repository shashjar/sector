import { useLayoutEffect, useRef, useState } from "react";
import { mhz } from "@/lib/practice/avionics";
import { atis, working, type Seat } from "@/lib/practice/flight/arrivalPrep";
import { MAX_CALL_LENGTH } from "@/lib/practice/flight/calls";
import { routeCom } from "@/lib/practice/flight/com";
import { Com } from "../Com";
import { clock } from "../FlightRoom";
import type { StackConnection } from "../stack/useStack";
import { box, button, primary } from "./Pad";
import type { Controls } from "./Workspace";

type Caption = Seat["captions"][number];
const words = (c: Caption) => [c.notice, c.text].filter(Boolean).join(" · ");

// Both channels can finish on the same step. Keep a separate annunciator
// for each and a single live region, including the blocked/partial cues.
export function Receiver({ controls, open }: { controls: Controls; open: () => void }) {
  const { seat, review } = controls;
  if (seat.stop) return <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-sm">
    <p className="flex-1 basis-44 text-accent-bright" role="alert">{seat.stop}</p>
    <button className={button} onClick={review}>Review</button>
  </div>;
  const route = routeCom(seat.reading.readings.com);
  return <button className="block min-h-11 w-full px-2 py-1 text-left text-sm" onClick={open}>
    <span role="log" aria-label="Last heard by channel" className="flex flex-wrap gap-x-3">
      {[working, atis].map(k => {
        const last = seat.captions.findLast(c => c.channelKHz === k);
        const selected = route.receive.some(r => r.channelKHz === k);
        return <span key={k} className="flex-1 basis-72">
          <span className={"mr-2 font-mono text-xs " + (k === working ? "text-[#a8f4fb]" : "text-[#efc584]")}>
            {k === working ? "Working" : "ATIS"}</span>
          {last ? <span key={last.tick}><span className="mr-2 font-mono text-xs text-text-dim"><span className="max-sm:sr-only">Heard </span>{clock(last.tick)}</span>
            {words(last)}</span> : <span className="text-text-dim">{selected ? "Listening" : "RX off"} · Open Radio</span>}
        </span>;
      })}
    </span>
  </button>;
}

export function Reception({ seat }: { seat: Seat }) {
  return <details>
    <summary className="min-h-11 cursor-pointer py-3 text-sm text-text-dim">Heard in text · {seat.captions.length}</summary>
    <ol aria-label="Received captions" className="max-h-60 overflow-y-auto text-sm">
      {seat.captions.toReversed().map(c => <li key={c.tick + "/" + c.channelKHz} className="border-t border-border py-2">
        <p className="font-mono text-xs text-text-dim">{clock(c.tick)} · {mhz(c.channelKHz)}</p>
        {words(c)}
      </li>)}
    </ol>
    {!seat.captions.length && <p className="text-sm text-text-dim">No captions received yet.</p>}
  </details>;
}

export function Channel({ controls, stack }: { controls: Controls; stack: StackConnection }) {
  const { seat, editing, edit, cancel, submitting, send, running } = controls;
  const com = seat.reading.readings.com;
  const tx = routeCom(com).transmit;
  const opened = useRef<HTMLButtonElement>(null);
  const entry = useRef<HTMLTextAreaElement>(null);
  const restore = useRef(false);
  const [draft, write] = useState<{ turn: object; text: string }>();
  const text = draft?.turn === seat.turn ? draft.text : "";
  const sending = seat.keyed;
  useLayoutEffect(() => {
    if (editing) {
      restore.current = true;
      entry.current?.focus();
    } else if (restore.current && !submitting) {
      restore.current = false;
      if (document.activeElement === document.body) opened.current?.focus();
    }
  }, [editing, submitting]);

  return <section className="space-y-2 text-sm" aria-label="Cruise radios">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="font-mono text-xs text-[#a8f4fb]">N734KT · {tx ? "TX " + mhz(tx.channelKHz) : "No TX"}</div>
      {!editing && <button ref={opened} className={primary} disabled={!tx || submitting || !!seat.stop || !!sending}
        onClick={edit}>{sending ? "On air" : "Your call"}</button>}
    </div>
    {editing ? <form className="space-y-2" autoComplete="off" onSubmit={e => {
      e.preventDefault();
      if (text.trim()) send({ kind: "call", turn: seat.turn, text });
    }} onKeyDown={e => {
      if (e.key === "Escape" && !e.nativeEvent.isComposing) cancel();
    }}>
      <label className="block">Your call
        <textarea ref={entry} value={text} rows={3} maxLength={MAX_CALL_LENGTH} className={box}
          autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={e => write({ turn: seat.turn, text: e.target.value })} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={!text.trim()}>Send and resume</button>
        <button type="button" className={button} onClick={cancel}>Keep draft</button>
      </div>
      <p className="text-xs text-text-dim">Simulated text only. Your selected transmitter carries this call. Delivery is separate.</p>
    </form> : <>
      {sending && <p role="status" className="text-accent-bright [overflow-wrap:anywhere]">{running ? "Sending" : "Paused mid-call"} · {sending.text}</p>}
      {text && !submitting && <p className="text-text-dim [overflow-wrap:anywhere]">Unsent · {text}</p>}
      {seat.stop ? null : <p className="text-xs text-text-dim">{running ? "MIC selects transmit. MON adds a receiver."
        : "Paused · A radio adjustment advances one step. Typing pauses both channels."}</p>}
    </>}
    <Reception seat={seat} />
    {!editing && <fieldset disabled={!!seat.stop} className="min-w-0">
      <Com state={com} editStandby={id => stack.edit?.(id === 1 ? "com1" : "com2")}
        dispatch={action => send({ kind: "instrument", action: { kind: "com", action } }, running ? undefined : "step")} />
    </fieldset>}
  </section>;
}

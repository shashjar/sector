import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { mhz, parseChannel } from "@/lib/practice/avionics";
import { parseNav, type InstrumentCommand, type InstrumentSeat } from "@/lib/practice/flight/indications";
import type { FrequencyId } from "@/lib/practice/flight/stack";
import { field, heading, key, primary } from "../../avionics/styles";
import type { FlightControls } from "../FlightRoom";
import type { StackConnection } from "./useStack";

type Controls = Pick<FlightControls<{ reading: InstrumentSeat }, { kind: "instrument"; action: InstrumentCommand }>,
  "seat" | "editing" | "send" | "cancel" | "edit" | "input">;

function Standby({ id, controls, priority }: { id: FrequencyId; controls: Controls; priority?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const nav = id === "nav", com = id === "com1" ? 1 : 2;
  const p = controls.seat.reading.readings;
  const [draft, edit] = useState((nav ? p.nav : p.com.radio[com]).standby);
  const [failed, fail] = useState(false);
  const parsed = nav ? parseNav(draft) : parseChannel(draft);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    input.current?.select();
    return () => node.close();
  }, []);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (parsed === null) return;
    const action: InstrumentCommand = nav ? { kind: "nav-standby", value: mhz(parsed) } :
      { kind: "com", action: { kind: "standby", com, value: mhz(parsed) } };
    if (!controls.send({ kind: "instrument", action })) fail(true);
  }
  return (
    <dialog ref={dialog} className="m-auto max-h-[95dvh] w-96 max-w-[95vw] rounded-xl border border-border-strong bg-surface p-4 text-text backdrop:bg-black/75"
      aria-label="Standby entry" onCancel={event => { event.preventDefault(); controls.cancel(); }}>
      <form onSubmit={submit} className="space-y-3" onKeyDown={event => {
        // Holding Enter on the standby button must not commit after focus
        // moves to the editor.
        if (event.key === "Enter" && event.repeat) event.preventDefault();
      }}>
        <p className="text-sm text-accent-bright">Simulation · Paused for entry</p>
        <label className={heading + " block"}>
          {nav ? "NAV" : "COM " + com} standby MHz
          <input ref={input} value={draft} className={field + " mt-2 block"} maxLength={12} aria-invalid={parsed === null}
            autoComplete="off" spellCheck={false} inputMode="decimal" onChange={e => edit(e.currentTarget.value)} />
        </label>
        {parsed === null && <p role="alert" className="text-sm text-accent-bright">
          {nav ? "Use 108.000–117.950 MHz in 50 kHz steps." : "Use 118.000–136.975 MHz in 25 kHz steps."}
        </p>}
        {failed && <p role="alert">Entry was not sent. Check the session.</p>}
        <div className="flex flex-wrap gap-2">
          <button className={primary} type="submit" disabled={parsed === null}>Set and resume</button>
          <button className={key} type="button" onClick={controls.cancel}>Cancel</button>
        </div>
      </form>
      {/* The page header is inert while this modal is open. A priority
          action has no access to the draft and cannot submit the form. */}
      {priority}
    </dialog>
  );
}

// Each host uses one editor at a time. A physical standby selection must
// not open a call draft as a side effect of pausing to type.
export function useRadioStack(controls: Controls, transmitHint?: string, priority?: ReactNode) {
  const [target, choose] = useState<FrequencyId>();
  if (target && !controls.editing) choose(undefined);
  const stack: StackConnection = {
    reading: controls.seat.reading,
    transmitHint,
    enqueue: action => controls.input?.enqueue({ kind: "instrument", action }) ?? false,
    edit(id) { choose(id); controls.edit(); },
  };
  const editor = controls.editing && target ? <Standby id={target} controls={controls} priority={priority} /> : null;
  return { stack, editor };
}

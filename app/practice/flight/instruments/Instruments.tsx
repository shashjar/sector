"use client";

import { useState } from "react";
import { specialCode, type Com as ComId } from "@/lib/practice/avionics";
import { instrumentLimit, type InstrumentSeat } from "@/lib/practice/flight/indications";
import { help, label, screen } from "../../avionics/styles";
import { Com } from "../Com";
import { button, Dial, Press, type Dispatch } from "./controls";
import { Navigation } from "./Navigation";
import { Scan } from "./Scan";

type Props = {
  seat: InstrumentSeat;
  dispatch: Dispatch;
  // A running host pauses for typed edits. The local inputs are for stopped benches.
  editStandby?: (com: ComId) => void;
  editNav?: () => void;
};
const pages = ["Flight", "COM", "NAV", "Code"] as const;
const digits = ["0", "1", "2", "3", "4", "5", "6", "7"] as const;

function Code({ seat, dispatch }: Props) {
  const { code, pending, mode } = seat.readings.xpdr;
  return (
    <>
      <Dial id="mode" name="Mode" value={mode} min={mode === "STBY"} max={mode === "ALT"} dispatch={dispatch} />
      {seat.avionics === "ready" && <>
        <div className={screen + " flex flex-wrap justify-around gap-2 text-center"}>
          <div>
            <p className={label}>Code</p>
            <output aria-label="Committed code" className="font-mono text-2xl text-[#92e6eb]">{code}</output>
          </div>
          <div>
            <p className={label}>Entry</p>
            <output aria-label="Code entry" className="font-mono text-2xl text-accent-bright">{pending.padEnd(4, "·")}</output>
          </div>
        </div>
        {specialCode(code) && <p role="status" className="text-sm text-accent-bright">Special selection · Simulation only</p>}
        <div className="grid grid-cols-4 gap-2">
          {digits.map(digit => <Press id={`digit-${digit}`} key={digit} name={digit} dispatch={dispatch} />)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Press id="clear" name="Clear last" disabled={!pending} dispatch={dispatch} />
          <Press id="cancel" name="Cancel" disabled={!pending} dispatch={dispatch} />
        </div>
        <p className={help}>The fourth digit changes the code.</p>
      </>}
      <p className={help}>Mode selector only. No transmission or altitude reporting.</p>
    </>
  );
}

/** Controlled, local seat. No aircraft truth, task, future events or failures. */
export function Instruments({ seat, dispatch, editStandby, editNav }: Props) {
  const [page, choose] = useState<typeof pages[number]>("Flight");
  const limit = instrumentLimit(seat);
  return (
    <section aria-label="Trainer A instruments" className="@container min-w-0 space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2 className={label}>Simulated panel</h2>
        <p role="status" className="text-xs text-text-dim">Main {seat.main} · Avionics {seat.avionics}</p>
      </div>
      <div role="group" aria-label="Panel view" className="grid grid-cols-2 gap-1 @min-[16rem]:grid-cols-4">
        {pages.map(name => <button key={name} type="button" className={button} aria-pressed={page === name}
          onClick={() => choose(name)}>{name}</button>)}
      </div>
      {limit && <p role="alert" className="text-sm text-accent-bright">{limit} · Exercise suspended</p>}
      <div className="grid min-w-0 gap-2">
        {page === "Flight" && <Scan seat={seat} />}
        {page === "COM" && <Com state={seat.readings.com} editStandby={editStandby}
          dispatch={action => dispatch({ kind: "com", action })} />}
        {page === "NAV" && <Navigation seat={seat} dispatch={dispatch} editNav={editNav} />}
        {page === "Code" && <Code seat={seat} dispatch={dispatch} />}
      </div>
    </section>
  );
}

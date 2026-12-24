import { useId, useState } from "react";
import { mhz, waypointLimit } from "@/lib/practice/avionics";
import { parseNav, type InstrumentSeat } from "@/lib/practice/flight/indications";
import { help, label, screen } from "../../avionics/styles";
import { button, Dial, Press, type Dispatch } from "./controls";
import { Course } from "./Scan";

type Props = { seat: InstrumentSeat; dispatch: Dispatch; editNav?: () => void };

function Tuner({ seat, dispatch, editNav }: Props) {
  const { active, standby } = seat.readings.nav;
  const [entry, setEntry] = useState<string | null>(null);
  const error = useId();
  const invalid = entry !== null && parseNav(entry) === null;
  function commit() {
    if (entry !== null && !invalid) {
      dispatch({ kind: "nav-standby", value: entry });
      setEntry(null);
    }
  }
  const input = "min-h-[44px] w-full min-w-0 rounded-md border border-accent/35 bg-accent-wash text-center font-mono text-lg text-accent-bright";
  return (
    <section aria-label="NAV receiver" className="grid gap-2">
      <div className={screen + " grid items-end gap-2 text-center @min-[17rem]:grid-cols-[1fr_auto_1fr]"}>
        <div>
          <p className={label}>Active</p>
          <output aria-label="NAV active MHz" className="grid min-h-[44px] items-center font-mono text-lg text-[#92e6eb]">
            {mhz(active)}
          </output>
        </div>
        <Press id="nav-transfer" name="Transfer NAV" dispatch={dispatch} disabled={invalid}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="size-6 text-[#92e6eb]">
            <path d="m15 3 5 5-5 5M4 8h16M9 11l-5 5 5 5M4 16h16" />
          </svg>
        </Press>
        <div>
          <p className={label}>Standby</p>
          {editNav ? <button type="button" onClick={editNav} aria-label="Edit NAV standby MHz"
            className={input}>{standby}</button> :
            <input aria-label="NAV standby MHz" className={input} inputMode="decimal" autoComplete="off" spellCheck={false}
              value={entry ?? standby} aria-invalid={invalid} aria-describedby={invalid ? error : undefined}
              onFocus={e => e.currentTarget.select()} onChange={e => setEntry(e.target.value)} onBlur={commit}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
                e.preventDefault();
                if (e.key === "Enter") commit();
                else setEntry(null);
              }} />}
        </div>
      </div>
      {invalid && <div className="flex flex-wrap items-center gap-2">
        <p role="alert" id={error} className="min-w-0 flex-1 text-xs text-accent-bright">Use 108.000–117.950 MHz in 50 kHz steps.</p>
        <button className={button} type="button" onClick={() => setEntry(null)}>Revert</button>
      </div>}
      <fieldset disabled={invalid} className="grid gap-2 @min-[17rem]:grid-cols-2">
        <Dial id="nav-outer" name="MHz" dispatch={dispatch} />
        <Dial id="nav-inner" name="kHz" dispatch={dispatch} />
      </fieldset>
    </section>
  );
}

export function Navigation({ seat, dispatch, editNav }: Props) {
  const { readings: p, selector: s } = seat;
  if (!s) return <Course p={p} />;
  const { draft, loaded, leg } = p;
  const position = s.before === null ? "Leg " + (s.leg! + 1)
    : s.before === draft.length ? "End" : "At " + (s.before + 1);
  return (
    <>
      <div className="grid gap-2 @min-[17rem]:grid-cols-[1fr_auto]">
        <Course p={p} />
        <Press id="navigator-src" name={"Select " + (p.source === "NAV" ? "GPS" : "NAV")} dispatch={dispatch} />
      </div>
      <Tuner seat={seat} dispatch={dispatch} editNav={editNav} />
      <section className="grid gap-2" aria-label="Navigator">
        <dl className={screen + " grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-1 text-sm"}>
          <dt className={label}>Draft</dt>
          <dd aria-label="Draft route">{draft.join(" → ") || "Empty"}</dd>
          <dt className={label}>Loaded</dt>
          <dd aria-label="Loaded route">{loaded.join(" → ") || "Empty"}</dd>
          <dt className={label}>Active</dt>
          <dd aria-label="Active leg" className="text-[#92e6eb]">
            {leg === null ? "None" : loaded[leg] + " → " + loaded[leg + 1]}
          </dd>
        </dl>
        <div className="grid gap-2 @min-[19rem]:grid-cols-2">
          <Dial id="navigator-outer" name="Position" value={position} dispatch={dispatch} />
          <Dial id="navigator-inner" name="Fix" value={s.fix} dispatch={dispatch} />
        </div>
        <div className="grid grid-cols-2 gap-2 @min-[16rem]:grid-cols-3">
          <Press id="navigator-add" name="Add" dispatch={dispatch} disabled={s.before === null || draft.length >= waypointLimit} />
          <Press id="navigator-del" name="Delete" dispatch={dispatch}
            disabled={s.before === null || s.before >= draft.length} />
          <Press id="navigator-cxl" name="Cancel" dispatch={dispatch} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Press id="navigator-load" name="Load" dispatch={dispatch} disabled={!!s.loadIssue} />
          <Press id="navigator-act" name="Activate" dispatch={dispatch} disabled={!s.supported} />
        </div>
        <p role="status" className={help}>{s.leg !== null
          ? "Leg " + (s.leg + 1) + " · " + loaded[s.leg] + " → " + loaded[s.leg + 1] + (s.supported ? "" : " · Unsupported")
          : s.loadIssue ?? "Load to save the draft. Cancel restores the loaded route."}</p>
      </section>
      <details className={help}>
        <summary className="min-h-11 cursor-pointer py-3">Fictional navigation limits</summary>
        <p>Position steps through draft slots, then loaded legs. Add inserts before a slot. Load and activate separately.
          Select the source on the CDI.</p>
        <p>Only DAM → QUARRY is modeled. GPS needs an active leg. NAV needs a usable local signal on 111.500 MHz.
          Left or right shows the course from the aircraft. Full scale is one nautical mile. No approach guidance.</p>
      </details>
    </>
  );
}

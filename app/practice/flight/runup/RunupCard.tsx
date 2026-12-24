import { checks, stops, type Check, type Direction, type RunupSeat } from "@/lib/practice/flight/runup";
import type { Command } from "@/lib/practice/flight/runup/bench";
import { help, key, label } from "../../avionics/styles";

export const titles: Record<Check, string> = {
  brake: "Parking handle", configuration: "Configuration", controls: "Pilot inputs", power: "Brake hold",
  idle: "Back at idle", area: "Area behind", brief: "Briefing",
};
const names: Record<Direction, string> = {
  push: "Push", pull: "Pull", left: "Roll left", right: "Roll right", leftPedal: "Left pedal", rightPedal: "Right pedal",
};
const detail: Record<Check, string> = {
  brake: "Handle set",
  configuration: "Avionics on · 28 V · Flaps up · Trim centered",
  controls: "Both stops on each axis, then centered",
  power: "50% · 1,650 rpm · 55 psi · Stationary",
  idle: "After hold · 750 rpm · 50 psi",
  area: "I considered the space behind",
  brief: "I briefed a reject, loss of power and who flies",
};
type Props = { drill: RunupSeat; command: (c: Command) => void };
export const button = key + " min-h-[44px]! min-w-[44px] px-1! focus-visible:outline-2 focus-visible:outline-accent";

function Travel({ drill, command }: Props) {
  const { canSample: enabled, travel } = drill;
  return (
    <div className="grid gap-1 pb-2">
      <div className="grid grid-cols-2 gap-1">
        {stops.map(stop =>
          <button key={stop} type="button" disabled={!enabled} className={button + " text-xs!"}
            aria-label={names[stop] + (travel.includes(stop) ? " sampled" : "")}
            onClick={() => command({ kind: "move", stop })}>{travel.includes(stop) && "✓ "}{names[stop]}</button>)}
      </div>
      <p className={help}>{enabled ? travel.length + " of 6 sampled. One step at each stop, then release." : "Input samples require idle, stopped with the handle set."}</p>
    </div>
  );
}

function Row({ check, drill, command }: Props & { check: Check }) {
  const state = drill.status[check];
  const reported = check === "area" || check === "brief";
  const checked = state === "Verified" || state === "Recorded" || state === "Self-reported";
  const canCheck = state === "Open" || state === "Recheck";
  const action = reported ? "Report" : state === "Recheck" ? "Recheck" : "Check";
  return (
    <div className="grid gap-2 border-t border-border py-2">
      <div className="grid items-center gap-2 @min-[13rem]:grid-cols-[1fr_auto]">
        <div>
          <p className="text-sm font-medium">{titles[check]}</p>
          <p className={help}>{detail[check]}</p>
        </div>
        {checked ? <p className="text-xs text-[#92e6eb] @min-[13rem]:max-w-[7rem] @min-[13rem]:text-right">
          ✓ {reported ? "Self-report" : "Recorded"}
        </p> :
          <button type="button" className={button + " min-w-[5rem]!"} disabled={!canCheck || drill.call === "pending"}
            aria-label={action + " " + titles[check]}
            onClick={() => command({ kind: "record", tick: drill.tick, check })}>{action}</button>}
      </div>
      {state === "Unavailable" && <p className={help}>Reading unavailable</p>}
      {state === "Recheck" && <p className="text-xs text-accent-bright">Changed since your check</p>}
      {check === "controls" && !checked && <Travel drill={drill} command={command} />}
    </div>
  );
}

/** Shared cue and observation sheet. The host continues to own input, time
 * and review. Only explicit observations can mark a row. */
export function RunupCard({ drill, command, continuous }: Props & { continuous?: boolean }) {
  return (
    <section aria-label="Run-up checks" className="@container grid min-w-0 content-start rounded-xl border border-border-strong bg-surface px-3">
      <div className="flex flex-wrap items-baseline justify-between gap-1 py-3">
        <h2 className="font-semibold text-white">Run-up checks</h2>
        <p className={label}>Trainer A · Rev 1</p>
      </div>
      <p className={help + " pb-2"}>Fictional targets at the display’s precision. Check only what you observed.</p>
      {checks.slice(0, 5).map(check => <Row key={check} check={check} drill={drill} command={command} />)}
      <div className="border-t border-border-strong pb-1 pt-3">
        <p className={label}>Your report only</p>
        <p className={help + " pt-1"}>Control freedom, clearance behind and briefing quality cannot be verified here.</p>
      </div>
      {checks.slice(5).map(check => <Row key={check} check={check} drill={drill} command={command} />)}
      <details className="border-t border-border text-xs text-text-dim">
        <summary className="min-h-11 cursor-pointer py-3">Trainer A bench limits</summary>
        <p className="pb-3">This takes place at the Bravo pad with the engine running. The disputed pre-start check
          and startup remain withheld. The time, distance and speed are simulator measurements.
          {continuous ? "An interruption cue is a separate practice prompt. Deferring it sends no reply."
            : "Each control or check in Steps advances the clock by 0.05 seconds."}
          Tachometer and oil readings lag the lever. Allow the readings to settle. No departure is simulated.</p>
      </details>
    </section>
  );
}

import type { Command, ParkingSeat } from "@/lib/practice/flight/parking";
import { switches, switchPosition, type Switch } from "@/lib/practice/flight/parking/shutdown";

type Checks = NonNullable<ParkingSeat["checks"]>;
const quiet = "min-h-11 text-sm text-text-dim underline underline-offset-4 hover:text-text";
const key = "min-h-11 rounded-md border border-border-strong bg-surface px-3 text-sm hover:bg-surface-2";

const groups = [
  { switches: ["parkingBrake"], expected: "Set at the assigned spot" },
  { switches: ["mixture", "ignition", "fuelValve"], expected: "Cutoff, off, closed · flaps up · 0 rpm" },
  { switches: ["avionics", "alternator", "battery"], expected: "All three switches off · buses dark" },
] as const;

export function EndChecks({ checks, brake, send }: { checks: Checks; brake: boolean; send: (command: Command) => void }) {
  const { interrupted, rpm, volts, rows, controls, revision } = checks;
  const lever = (id: Switch) => <button className={key + " py-1 text-left"} key={id}
    onClick={() => send({ kind: "switch", control: id })}>
    <span className="block text-xs text-text-dim">{switches[id]}</span>
    <span className="block font-medium capitalize">{switchPosition(controls, brake, checks.trim, id)}</span>
  </button>;
  return <section aria-label="End checks">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h2 className="text-base font-semibold">{interrupted ? "Checks set aside" : "Trainer A · end checks"}</h2>
      <button className={quiet} onClick={() => send({ kind: interrupted ? "resume" : "aside" })}>
        {interrupted ? "Resume checks" : "Set aside"}
      </button>
    </div>
    <p className="mb-2 text-sm text-text-dim">
      {interrupted ? "Switches still work. Resume to verify changes."
        : "Compare the final settings in any order. Fictional equipment study only."}
    </p>
    <p className="flex flex-wrap items-center gap-x-4 text-sm tabular-nums">
      <span>{rpm === null ? "Tach unavailable" : rpm + " rpm"}</span>
      <span>{volts === null ? "Meter dark" : volts + " V"}</span>
      <button className={quiet} onClick={() => send({ kind: "settle" })}>Wait 4 seconds</button>
    </p>
    {groups.map((group, i) => {
      const { title, state } = rows[i];
      const enabled = !interrupted && (state === "Open" || state === "Recheck");
      const set = group.switches;
      return <div key={title} className="border-t border-border py-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="text-xs leading-5 text-text-dim">{group.expected}</p>
          </div>
          <button className={key + " min-w-24 font-medium aria-disabled:cursor-default aria-disabled:border-transparent aria-disabled:bg-transparent aria-disabled:text-text-dim"}
            aria-label={title + " · " + (state === "Open" ? "Check" : state)}
            aria-disabled={!enabled} onClick={() => enabled && send({ kind: "check", index: i, revision })}>
            {state === "Open" ? "Check" : state === "Verified" ? <span className="text-[#9fe3c6]">Verified</span> : state}
          </button>
        </div>
        <div className={set.length === 1 ? "mt-1 flex gap-1.5" : "mt-1 grid gap-1.5"}
          style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,5.5rem),1fr))" }}>
          {set.map(lever)}
        </div>
        {i === 1 && checks.trim !== 0 && <div className="mt-2">{lever("trim")}</div>}
        {i === 1 && (controls.flapsDeg > 0 || (checks.flapReading ?? 0) > 0.5) && (
          <div className="mt-2 flex items-center gap-2 text-sm">
            {controls.flapsDeg > 0 && lever("flapsDeg")}
            <span>Flaps indicate {checks.flapReading === null ? "—" : Math.round(checks.flapReading) + "°"}</span>
          </div>
        )}
      </div>;
    })}
  </section>;
}

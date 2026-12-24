import type { RampCommand, RampSeat } from "@/lib/practice/flight/rampPhase";
import type { FlightControls } from "../FlightRoom";
import { hold, key, keys, latch, type Binding } from "../cockpit/Handling";
import { motion } from "./motion";
import styles from "./ramp.module.css";

export type Controls = FlightControls<RampSeat, RampCommand>;

const pedals = { b: keys.b, p: keys.p, ArrowLeft: hold("rudder", -1), ArrowRight: hold("rudder") };
const button = key + " px-1 text-xs sm:text-sm";
const speed = (n: number) => n > 0 && n < 0.01 ? "<0.01" : n.toFixed(2);

export function TaxiBar({ controls, binding, diagram }: { controls: Controls; binding: Binding; diagram: () => void }) {
  const { seat, input } = controls;
  const { surface: p, turning, settings: { controls: c }, reading: { readings: d } } = seat;
  const { location, measure } = motion(p);
  const heading = Math.round(p.headingTrueDeg) % 360;
  const power = Math.round(c.throttle * 100);
  return (
    <section aria-label="Taxi controls" onKeyDown={e => {
      if (!input || e.key !== "d" || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey
        || e.nativeEvent.isComposing || e.target !== document.activeElement) return;
      e.preventDefault();
      diagram();
    }} className={styles.pedals + " @container isolate shrink-0 border-t border-border-strong bg-[#0d161e] p-1.5 sm:px-3"}>
      <div className={styles.readings + " grid grid-cols-2 @min-[17rem]:grid-cols-[auto_1fr_auto] items-center gap-x-2 px-1 pb-1 font-mono text-xs text-text-dim tabular-nums sm:text-sm @min-[42rem]:flex @min-[42rem]:justify-between"}>
        <div className="flex flex-col @min-[42rem]:flex-row @min-[42rem]:items-baseline @min-[42rem]:gap-4">
          <span className={"font-bold " + (p.speedMps > 4 ? "text-accent-bright" : "text-[#acf2ff]")}>
            {speed(p.speedMps)} m/s
          </span>
          <span>{String(heading).padStart(3, "0")}°T · {power}%</span>
        </div>
        <div className="text-center @max-[17rem]:order-first @max-[17rem]:col-span-2">
          <p className="text-text">{location}</p>
          <p className="text-[#acf2ff]">{measure}</p>
        </div>
        <div className="text-right">
          <p>{Math.round(d.rpm)} rpm</p>
          <p>{Math.round(d.oilPsi)} psi</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1 @min-[15rem]:grid-cols-4 @min-[36rem]:grid-cols-8">
        <button {...binding.button({ kind: "set", control: "parkingBrake", value: !c.parkingBrake }, pedals)}
          aria-pressed={c.parkingBrake} aria-label="Parking brake" className={latch + " text-xs sm:text-sm"}>
          {c.parkingBrake ? "Park set" : "Park off"}
        </button>
        {([0, 0.1, 0.3] as const).map(value => (
          <button key={value} className={button} aria-pressed={value === c.throttle} aria-label={"Throttle " + (value ? value * 100 + "%" : "idle")}
            {...binding.button({ kind: "set", control: "throttle", value }, pedals)}>{value ? value * 100 + "%" : "Idle"}</button>
        ))}
        <button {...binding.button(pedals.ArrowLeft, pedals)} className={button} aria-pressed={c.rudder < 0} aria-label="Steer left">← Left</button>
        <button {...binding.button(pedals.b, pedals)} className={button + " font-semibold!"} aria-pressed={c.brake > 0}>Brake</button>
        <button {...binding.button(pedals.ArrowRight, pedals)} className={button} aria-pressed={c.rudder > 0} aria-label="Steer right">Right →</button>
        <button className={button} aria-pressed={turning} disabled={!input || (!turning && !seat.canTurn)}
          title="Hold full left rudder until north. You control where to start the turn."
          onClick={() => input?.enqueue({ kind: "turn", active: !turning })}>{turning ? "Cancel" : "Left to N"}</button>
      </div>
    </section>
  );
}

export function HandlingNote() {
  return (
    <details className="border-t border-border text-sm text-text-dim">
      <summary className="min-h-11 cursor-pointer py-3 text-[#acf2ff]">Taxi controls and chart references</summary>
      <div className="space-y-2 pb-3">
        <p>Park set holds the airplane at low power. Check for motion when adding power. Release it to roll. In this model, 30% adds speed, 10% keeps it steady on level pavement and Idle lets it fall. Watch the speed. Above 4 m/s a tight turn can end the exercise.</p>
        <p>Hold Brake to slow. While a pedal or throttle preset has focus, you can also hold B, steer with ← and → or open the diagram with D without releasing the brake. A pause releases held controls and keeps the throttle position.</p>
        <p>Left to N applies full left pedal until true north. You choose the bend and start the turn. A pause or a pedal input cancels the assist. It cannot follow a drawing or stop the airplane.</p>
        <p>Bend distances are measured east from the airplane’s reference point. Runway distances use the nearest edge of the footprint. A practice hold needs a complete stop with the nose within about 8 m of the line, still clear. If unsure, stop early and clarify.</p>
        <p>These are aids for a fictional trainer. Real turning, power and braking vary.</p>
      </div>
    </details>
  );
}

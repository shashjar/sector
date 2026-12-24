import { useRef, type PointerEvent, type ReactNode } from "react";
import { challengeAvailable, trend, type View } from "@/lib/practice/flight/airwork";
import { lessonTicks, targetFt } from "@/lib/practice/flight/airwork/flight";
import type { Actuation, ControlFrame } from "@/lib/practice/flight/input";
import { useControlInput } from "../ControlInput";
import { bearing, caption, feet, key, primary, seconds, signed, type Controls } from "./common";

function Value({ name, value, title, detail }: { name: string; value: string; title: string; detail: string }) {
  return (
    <div className="min-w-0 px-1 text-center">
      <dt className={caption}>{name}</dt>
      <dd>
        <output aria-label={title} aria-live="off" className="block font-mono text-xl leading-tight font-medium tabular-nums text-[#b9f4f2] sm:text-3xl">
          {value}
        </output>
        <span className="block font-mono text-xs tabular-nums text-text-dim">{detail}</span>
      </dd>
    </div>
  );
}

export function Scan({ view }: { view: View }) {
  const { point: p, trail } = view;
  const change = trend(trail);
  return (
    <div className="space-y-1 border-y border-border bg-surface py-1.5 sm:space-y-2 sm:py-3">
      <dl aria-label="Indicated readings" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.55rem),1fr))] divide-x divide-border">
        <Value name="kt IAS" value={p.speed.toFixed(1)} title="Indicated airspeed, knots"
          detail={change === null ? "4 s Δ" : signed(change, 1) + " / 4s"} />
        <Value name="ft MSL" value={feet(p.altitude)} title="Altitude, feet MSL"
          detail={signed(p.altitude - targetFt) + " ft"} />
        <Value name="ft/min" value={signed(p.vertical)} title="Vertical speed, feet per minute" detail="VSI" />
        <Value name="HDG M" title="Magnetic heading" value={bearing(p.heading)} detail="Ref 357°" />
      </dl>
      <div className="flex flex-wrap justify-evenly gap-x-2 px-1 font-mono text-xs tabular-nums text-text-dim sm:text-sm">
        <span>Pitch {signed(p.pitch, 1)}°</span>
        <span>Bank {Math.abs(p.bank).toFixed(1)}°{Math.abs(p.bank) < 0.05 ? "" : p.bank > 0 ? " R" : " L"}</span>
        <span>{Math.round(p.rpm)} rpm</span>
        <span>Ball {p.ball === null ? "—" : p.ball === 0 ? "center" : p.ball < 0 ? "left" : "right"}</span>
      </div>
    </div>
  );
}

const pull = { kind: "hold", control: "pitch", value: 14 / 36 } as const;
const push = { ...pull, value: -pull.value } as const;
const right = { kind: "hold", control: "roll", value: 0.2 } as const;
const left = { ...right, value: -right.value } as const;
const trimUp = { kind: "trim", step: 1 } as const, trimDown = { kind: "trim", step: -1 } as const;
const percent = (n: number): Actuation => ({
  kind: "set", control: "throttle", value: Math.min(100, Math.max(0, n)) / 100,
});
type Binding = ReturnType<typeof useControlInput>;

function Lever({ name, min, max, value, text, input, change, children }: {
  name: string; min: number; max: number; value: number; text: string; input: Binding;
  change: (next: number) => Actuation; children: ReactNode;
}) {
  const edge = (step: number, side: string) => (
    <button {...input.button(change(value + step))} className={key} aria-label={side + " " + name}>{step > 0 ? "+" : "−"}</button>
  );
  const increment = name === "Throttle" ? 5 : 1;
  const track = useRef<HTMLSpanElement>(null);
  const page = name === "Throttle" ? 10 : 4;
  const less = change(value - 1), more = change(value + 1);
  const slider = input.button(change(value), {
    ArrowLeft: less, ArrowDown: less, ArrowRight: more, ArrowUp: more,
    Home: change(min), End: change(max), PageUp: change(value + page), PageDown: change(value - page),
  });
  function drag(event: PointerEvent<HTMLDivElement>) {
    const bounds = track.current?.getBoundingClientRect();
    if (!bounds?.width) return;
    const project = (x: number) => [change(Math.round(min + (max - min) * (x - bounds.left) / bounds.width))];
    input.pointer(event, project(event.clientX), { drag: e => project(e.clientX) });
  }
  const position = 100 * (value - min) / (max - min) + "%";
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 @min-[15rem]/controls:grid-cols-[4.65rem_auto_minmax(0,1fr)_auto]">
      <span className="col-span-3 flex justify-between text-sm @min-[15rem]/controls:col-span-1 @min-[15rem]/controls:block">
        <strong className="block font-medium">{name}</strong>{children}
      </span>
      {edge(-increment, "Decrease")}
      <div role="slider" aria-label={name} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}
        aria-disabled={slider.disabled} tabIndex={slider.disabled ? -1 : 0} onKeyDown={slider.onKeyDown} onPointerDown={drag}
        className="flex min-h-[44px] min-w-0 cursor-ew-resize touch-pinch-zoom items-center rounded-md px-3 select-none aria-disabled:opacity-60">
        <span ref={track} aria-hidden className="relative h-1.5 w-full rounded-full bg-border-strong">
          <span className="block h-full rounded-full bg-accent" style={{ width: position }} />
          <span className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-surface-2 bg-accent-bright shadow-md"
            style={{ left: position }} />
        </span>
      </div>
      {edge(increment, "Increase")}
    </div>
  );
}

export function FlightControls({ controls }: { controls: Controls }) {
  const { input: device, seat: view } = controls;
  const input = useControlInput({
    active: !!device, signal: device?.signal,
    send: (frame: ControlFrame) => device?.enqueue({ kind: "control", frame }) ?? false,
    pause: () => device?.pause(),
  });
  const { demand, point: p, stopped, level, raised } = view;
  const power = Math.round(100 * demand.drive), trim = Math.round(24 * demand.trim);
  const keys = {
    ArrowUp: push, ArrowDown: pull, ArrowLeft: left, ArrowRight: right, p: "pause",
    t: trimUp, g: trimDown, "=": percent(power + 5), "-": percent(power - 5),
  } as const;
  const hold = (action: typeof left | typeof right | typeof pull | typeof push, name: string, text: string) => (
    <button {...input.button(action, keys)} aria-label={name}
      aria-pressed={demand[action.control] === action.value}
      className={key + " touch-none select-none"}>{text}</button>
  );
  const remaining = targetFt - p.altitude;
  const estimate = remaining > 0 && p.vertical >= 150 ? Math.round(60 * remaining / p.vertical) : null;
  return (
    <div className="@container/controls flex min-w-0 flex-col gap-2 bg-surface p-2 sm:gap-3 sm:p-4 lg:gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-sm font-medium sm:text-lg">Level at <span className="font-mono text-accent-bright">{feet(targetFt)} ft</span></h2>
        <span className="text-xs tabular-nums text-text-dim sm:text-sm">
          {remaining <= 0 ? "At or above target" : estimate !== null ? "≈ " + estimate + " s at this rate" : "Ref 87 kt"}
        </span>
      </div>
      {stopped && <p role="alert" className="text-sm text-accent-bright">{stopped}. Stop to review.</p>}
      {!stopped && !device && <p className="text-sm text-accent-bright">Resume to fly. If 3D lags, try Sketch.</p>}
      {!stopped && device && p.tick >= lessonTicks - 200 && (
        <p className="text-sm text-accent-bright">Exercise ends in {Math.ceil((lessonTicks - p.tick) / 20)} s</p>
      )}
      <div className="space-y-1">
        <Lever name="Throttle" min={0} max={100} value={power} text={power + "%"} input={input} change={percent}>
          <span className="font-mono text-[#b9f4f2]">{power}%</span>
        </Lever>
        <Lever name="Trim" min={-24} max={24} value={trim} text={Math.abs(trim) + (trim > 0 ? " nose up" : trim < 0 ? " nose down" : " neutral")}
          input={input} change={n => ({ kind: "set", control: "trim", value: Math.max(-1, Math.min(1, n / 24)) })}>
          <span className="font-mono text-[#b9f4f2]">{signed(trim)}</span>
        </Lever>
      </div>
      <div role="group" aria-label="Yoke" className="space-y-1">
        <p className="flex flex-wrap justify-between gap-x-1 text-sm">
          <span>Hold yoke</span>
          <span className="font-mono text-text-dim">{demand.pitch ? (demand.pitch > 0 ? "Pull" : "Push") + " 23 mm" : "Pitch free"}
            {demand.roll ? (demand.roll > 0 ? " · R" : " · L") : ""}</span>
        </p>
        <div className="grid grid-cols-2 gap-1 @min-[15rem]/controls:grid-cols-4">
          {hold(left, "Roll left", "Left")}
          {hold(push, "Push nose down", "Push")}
          {hold(pull, "Pull nose up", "Pull")}
          {hold(right, "Roll right", "Right")}
        </div>
      </div>
      <div className="grid gap-1 @min-[15rem]/controls:grid-cols-[1.4fr_1fr]">
        <button className={primary} disabled={!device || !!level} onClick={() => device?.enqueue({ kind: "level" })}>
          {level ? "Marked at " + feet(level.altitude) + " ft" : "Mark level-off"}
        </button>
        <button className={key} onClick={controls.review}>Discontinue</button>
      </div>
      <p className="text-xs text-text-dim sm:text-sm">Mark records the decision. You still fly the recovery.</p>
      <details className="border-t border-border text-sm">
        <summary className="min-h-[44px] cursor-pointer content-center font-medium">Flying this trainer</summary>
        <div className="space-y-2 text-text-dim">
          <p>Start level at 50% throttle and neutral trim. This model can hold a climb near 87 kt with about 85% throttle and a 23 mm pull.
            Coordinate pitch and power. Trim relieves pressure. Positive trim moves the nose up.</p>
          <p>On a yoke button, hold ↓ to pull, ↑ to push or ← and → to roll. Release centers the yoke. Bank persists until you level the wings.
            Step throttle with − and =, trim with T and G. P pauses. Rudder stays neutral.
            On a slider, press an arrow for one step. Page Up or Page Down moves farther. Home and End select the limits.</p>
          <p>IAS is indicated airspeed. The change spans four seconds. VSI is vertical speed and lags.
            The time estimate assumes that rate continues. Altitude difference is relative to {feet(targetFt)} ft.</p>
        </div>
      </details>
      <section aria-label="Optional challenge" className="space-y-2 border-t border-border pt-2 text-sm">
        {raised ? <p>Trim change requested at {seconds(raised.tick)}. What changed in the scan?</p> : <>
          <p className="text-text-dim">Optional change above 200 ft/min. Move trim once to +24, leaving power alone.</p>
          <button className={key + " w-full"} disabled={!device || !challengeAvailable(view, p)}
            onClick={() => device?.enqueue({ kind: "challenge" })}>Request trim change</button>
        </>}
      </section>
    </div>
  );
}

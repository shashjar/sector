import { useId, useRef, type PointerEvent } from "react";
import type { Actuation, Spring } from "@/lib/practice/flight/input";
import type { useControlInput } from "../ControlInput";
import type { PhysicalControls } from "./model";

export type Binding = ReturnType<typeof useControlInput>;
export const hold = (control: Spring, value = 1): Actuation => ({ kind: "hold", control, value });
export const keys = {
  q: hold("look", -1), e: hold("look"), v: { kind: "reset-view" }, b: hold("brake"), p: "pause",
} as const;
const target = "min-h-[44px] min-w-[44px] touch-pinch-zoom select-none rounded-md border border-border-strong bg-surface-2 px-1 py-1 text-sm font-medium enabled:hover:border-text-dim enabled:active:bg-border disabled:text-text-dim";
export const key = target + " aria-pressed:border-accent aria-pressed:bg-accent-wash aria-pressed:text-accent-bright";
export const latch = target + " aria-pressed:border-[#74989e] aria-pressed:bg-[#152b31] aria-pressed:text-[#b9f4f2]";
export const line = "flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm font-medium";
export const readout = "font-mono text-sm tabular-nums text-text";
export const row = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.8rem),1fr))] gap-1";

const limit = (n: number) => Math.max(-1, Math.min(1, n));
const throttle = (n: number): Actuation => ({
  kind: "set", control: "throttle", value: Math.max(0, Math.min(100, Math.round(n))) / 100,
});

export function Throttle({ value, input }: { value: number; input: Binding }) {
  const instructions = useId();
  const track = useRef<HTMLSpanElement>(null);
  const setting = Math.round(value * 100);
  const more = throttle(setting + 5), less = throttle(setting - 5);
  const slider = input.button(throttle(setting), {
    ...keys, ArrowLeft: less, ArrowDown: less, ArrowRight: more, ArrowUp: more,
    Home: throttle(0), End: throttle(100), PageUp: throttle(setting + 10), PageDown: throttle(setting - 10),
  });
  function drag(event: PointerEvent<HTMLDivElement>) {
    const rect = track.current?.getBoundingClientRect();
    if (!rect?.width) return;
    const project = (x: number) => [throttle(100 * (x - rect.left) / rect.width)];
    input.pointer(event, project(event.clientX), { drag: e => project(e.clientX) });
  }
  return (
    <div className="space-y-1.5">
      <div className={line}>
        <span>Throttle</span>
        <span className={readout}>{setting}%{setting === 0 ? " · Idle" : setting === 100 ? " · Full" : ""}</span>
      </div>
      <div className="flex gap-1.5">
        <button {...input.button(less, keys)} className={key} aria-label="Decrease throttle">−</button>
        <div role="slider" aria-label="Throttle" aria-valuenow={setting} aria-valuemin={0} aria-valuemax={100}
          tabIndex={slider.disabled ? -1 : 0} aria-disabled={slider.disabled} aria-describedby={instructions} onKeyDown={slider.onKeyDown}
          aria-valuetext={setting + "%"} onPointerDown={drag} className={key + " flex flex-1 cursor-ew-resize flex-col justify-center px-3"}>
          <span ref={track} aria-hidden className="relative block h-2 rounded-full bg-bg shadow-inner">
            <span className="block h-full rounded-full bg-accent" style={{ width: setting + "%" }} />
            <span className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-text-dim bg-bg shadow-md inset-ring-4 inset-ring-border"
              style={{ left: setting + "%" }} />
          </span>
        </div>
        <button {...input.button(more, keys)} className={key} aria-label="Increase throttle">+</button>
      </div>
      <p id={instructions} className="sr-only">
        Each press moves 5% with arrows or 10% with Page Up and Page Down. Home selects idle. End selects full.
      </p>
    </div>
  );
}

const steer = { ...keys, ArrowLeft: hold("rudder", -1), ArrowRight: hold("rudder") };
type Group = { controls: PhysicalControls; input: Binding };
export function Pedals({ controls: c, input }: Group) {
  const direction = !c.rudder ? "Center" : (c.rudder > 0 ? "Right " : "Left ") + Math.round(50 * Math.abs(c.rudder)) + " mm";
  return (
    <div className="space-y-1.5">
      <div className={line}>
        <span>Pedals</span>
        <span className={readout}>{direction} · Brake {Math.round(c.brake * 15)}°</span>
      </div>
      <div className={row}>
        <button {...input.button(steer.ArrowLeft, steer)} aria-pressed={c.rudder < 0} aria-label="Rudder left" className={key}>← Left</button>
        <button {...input.button(keys.b, steer)} aria-pressed={c.brake > 0} className={key}>Brake</button>
        <button {...input.button(steer.ArrowRight, steer)} aria-pressed={c.rudder > 0} aria-label="Rudder right" className={key}>Right →</button>
      </div>
    </div>
  );
}

const fly = {
  ...keys, ArrowUp: hold("pitch", -1), ArrowDown: hold("pitch"),
  ArrowLeft: hold("roll", -1), ArrowRight: hold("roll"),
};
export function Yoke({ controls: c, input, assisted }: Group & { assisted: boolean }) {
  const instructions = useId();
  const binding = input.button(fly.ArrowDown, fly);
  function drag(event: PointerEvent<HTMLButtonElement>) {
    // Pointer events can still reach a disabled button via its SVG children.
    if (assisted || binding.disabled) return;
    const { clientX, clientY } = event;
    input.pointer(event, [hold("pitch", 0), hold("roll", 0)], {
      drag: e => [hold("pitch", limit((e.clientY - clientY) / 48)), hold("roll", limit((e.clientX - clientX) / 48))],
    });
  }
  const pitch = !c.pitch ? "Centered" : (c.pitch > 0 ? "Pull " : "Push ") + Math.round(60 * Math.abs(c.pitch)) + " mm";
  const roll = !c.roll ? "0°" : (c.roll > 0 ? "Right " : "Left ") + Math.round(90 * Math.abs(c.roll)) + "°";
  return (
    <button {...binding} disabled={assisted || binding.disabled}
      aria-label="Yoke" aria-describedby={instructions} onPointerDown={drag}
      className={key + " flex w-full flex-wrap items-center justify-evenly gap-x-2 enabled:cursor-move"}>
      <svg viewBox="-64 -68 128 136" width="82" height="86" className="@min-[36rem]:size-[116px]" aria-hidden>
        <path d="M0 -64V64 M-62 0H62" stroke="var(--border-strong)" strokeDasharray="3 5" />
        <g transform={"translate(0," + c.pitch * 9 + ") rotate(" + c.roll * 90 + ")"}>
          <path d="M-42 -4Q-42 7 -35 7L-18 1H18L35 7Q42 7 42 -4" fill="none" stroke="var(--text-dim)" strokeWidth="8" />
          {[-42, 42].map(x => (
            <g key={x}>
              <rect x={x - 7} y="-27" width="14" height="33" rx="6" fill="var(--bg)" stroke="var(--text-dim)" strokeWidth="2" />
              <path d={"M" + (x - 3) + " -14h6 m-6 4h6 m-6 4h6"} stroke="var(--border-strong)" strokeWidth="2" />
            </g>
          ))}
          <circle cx="-42" cy="-20" r="3" fill={c.ptt ? "var(--accent)" : "var(--text-dim)"} />
          <circle r="14" fill="var(--bg)" stroke="var(--border-strong)" strokeWidth="2" />
          <path d="M0 -8L-5 4H5Z" fill="var(--accent)" />
        </g>
      </svg>
      <span id={instructions} className="space-y-1 text-left">
        <span className="block">{pitch} · {roll}</span>
        <span className="block text-text-dim">{assisted ? "Assist holds center" : "Drag or hold arrows"}</span>
        {!assisted && <span className="block text-text-dim">↑ Push · ↓ Pull</span>}
      </span>
    </button>
  );
}

export function Trim({ controls: { trim }, input }: Group) {
  const up = { kind: "trim", step: 1 } as const, down = { kind: "trim", step: -1 } as const;
  const wheel = { ...keys, ArrowUp: up, ArrowDown: down };
  return (
    <div className="space-y-2">
      <div className={line}>
        <span>Trim wheel</span>
        <span className={readout}>{!trim ? "Centered" : (trim > 0 ? "Nose up " : "Nose down ") + Math.round(360 * Math.abs(trim)) + "°"}</span>
      </div>
      <div aria-hidden className="relative mx-1 h-1.5 rounded-full bg-border-strong">
        <div className="absolute -top-1 left-1/2 h-3.5 w-px bg-text-dim" />
        <div className="absolute -top-1 h-3.5 w-2 -translate-x-1/2 rounded-sm bg-accent" style={{ left: (1 + trim) * 50 + "%" }} />
      </div>
      <div className={row}>
        <button {...input.button(down, wheel)} aria-label="Trim nose down" className={key}>Nose down</button>
        <button {...input.button(up, wheel)} aria-label="Trim nose up" className={key}>Nose up</button>
      </div>
    </div>
  );
}

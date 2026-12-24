import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { createRoot } from "react-dom/client";
import { useControlInput } from "@/app/practice/flight/ControlInput";
import type { Actuation, ControlFrame, Spring } from "@/lib/practice/flight/input";

// A private bench for command routing only. No engine, instructions or motion.
const neutral = { rudder: 0, brake: 0, look: 0, pitch: 0, roll: 0, start: 0, transmit: 0 };
const initial = { ...neutral, trim: 0, battery: false, source: "", frames: 0 };
function apply(before: typeof initial, frame: ControlFrame) {
  const s = { ...before, source: frame.source, frames: before.frames + 1 };
  for (const a of frame.actions) {
    switch (a.kind) {
      case "hold": s[a.control] = a.value; break;
      case "release": s[a.control] = 0; break;
      case "set": if (a.control === "battery") s.battery = a.value; break;
      case "trim": s.trim = Math.max(-24, Math.min(24, s.trim + a.step)); break;
      case "reset-view": s.look = 0; break;
      case "neutral": Object.assign(s, neutral); break;
    }
  }
  return s;
}
const hold = (control: Spring, value = 1): Actuation => ({ kind: "hold", control, value });
const keys = {
  ArrowLeft: hold("rudder", -1), ArrowRight: hold("rudder"), b: hold("brake"),
  q: hold("look", -1), e: hold("look"), v: { kind: "reset-view" }, p: "pause",
} as const;
const key = "min-h-[44px] touch-pinch-zoom select-none rounded-md border border-border-strong px-1 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";
const row = "grid grid-cols-3 gap-2";
const limit = (n: number) => Math.max(-1, Math.min(1, n));
const side = (n: number, zero: string) => n === 0 ? zero : n > 0 ? "Right" : "Left";

function Bench() {
  const [s, set] = useState(initial);
  const [status, change] = useState<"Ready" | "Paused" | "Pilot">("Ready");
  const active = status === "Pilot";
  const guide = useRef<HTMLDialogElement>(null);
  const pause = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (active) pause.current?.focus({ preventScroll: true }); }, [active]);
  const controls = useControlInput({
    active,
    send(frame) {
      set(state => apply(state, frame));
      return true;
    },
    pause() {
      set(state => ({ ...state, ...neutral }));
      change("Paused");
    },
  });
  function yoke(event: PointerEvent<HTMLElement>) {
    const { clientX, clientY } = event;
    controls.pointer(event, [hold("pitch", 0), hold("roll", 0)], {
      drag: e => [hold("pitch", limit((e.clientY - clientY) / 44)), hold("roll", limit((e.clientX - clientX) / 44))],
    });
  }
  // One picking surface, three hit regions. Keyboard access stays individual.
  const switches: Actuation[] = [{ kind: "set", control: "battery", value: !s.battery }, hold("start"), { kind: "neutral" }];
  function pick(event: PointerEvent<HTMLElement>) {
    const surface = event.currentTarget;
    const region = (x: number, y: number) => Array.from(surface.children)
      .findIndex(child => child.contains(document.elementFromPoint(x, y)));
    const picked = region(event.clientX, event.clientY);
    if (picked < 0) return;
    event.stopPropagation();
    controls.pointer(event, [switches[picked]], { sameTarget: e => region(e.clientX, e.clientY) === picked });
  }
  function button(label: string, action: Actuation, selected?: boolean) {
    return <button {...controls.button(action, keys)} aria-pressed={selected}
      className={key + (selected ? " border-accent bg-accent-wash text-accent-bright" : " bg-surface")}>
      {label}
    </button>;
  }
  return (
    <main className="h-dvh overflow-y-auto" data-source={s.source} data-frames={s.frames}>
      <div className="mx-auto max-w-lg space-y-3 px-3 pb-6">
        <header className="sticky top-0 flex items-center justify-between gap-2 border-b border-border bg-bg py-3">
          <div>
            <p className="label text-accent-bright">Simulation</p>
            <h1 className="mt-1 text-lg font-semibold">Ramp controls</h1>
          </div>
          <span role="status" className="text-xs text-text-dim">{status}</span>
          {active
            ? <button key="pause" ref={pause} type="button" className={key + " px-3"} onClick={controls.pause}>Pause</button>
            : <button key="resume" type="button" className={key + " bg-accent-wash text-accent-bright"}
              onClick={() => change("Pilot")}>{status === "Ready" ? "Take controls" : "Resume"}</button>}
        </header>
        <dl className={row + " rounded-lg border border-border bg-surface px-2 py-3 text-center"}>
          {[
            ["Steering", side(s.rudder, "Center")], ["Brake", s.brake ? "Full" : "Released"], ["View", side(s.look, "Ahead")],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="label">{name}</dt>
              <dd className="mt-1 font-mono text-[0.95rem]">{value}</dd>
            </div>
          ))}
        </dl>
        <section className="space-y-2" aria-label="Flight controls">
          <div className={row}>
            {button("Steer left", hold("rudder", -1), s.rudder < 0)}
            {button("Brake", hold("brake"), !!s.brake)}
            {button("Steer right", hold("rudder"), s.rudder > 0)}
          </div>
          <div className={row}>
            {button("Look left", hold("look", -1), s.look < 0)}
            {button("Reset view", { kind: "reset-view" })}
            {button("Look right", hold("look"), s.look > 0)}
          </div>
          <button {...controls.button(hold("pitch"), {
            ...keys, ArrowLeft: hold("roll", -1), ArrowRight: hold("roll"), ArrowDown: hold("pitch"), ArrowUp: hold("pitch", -1),
          })} className={key + " flex w-full items-center justify-between bg-surface px-3 py-3"}
            aria-label="Yoke" onPointerDown={yoke}>
            <span>Yoke</span>
            <span className="font-mono text-xs text-text-dim">
              Pitch {Math.round(s.pitch * 100)}% · Roll {Math.round(s.roll * 100)}%
            </span>
          </button>
          <div className={row}>
            {button("Trim down", { kind: "trim", step: -1 })}
            <p className="self-center text-center font-mono text-sm">Trim {s.trim * 15}°</p>
            {button("Trim up", { kind: "trim", step: 1 })}
          </div>
          <div className={row} role="group" aria-label="Switches" onPointerDownCapture={pick}>
            {button("Battery", switches[0], s.battery)}
            {button("Start", switches[1], !!s.start)}
            {button("Neutral", switches[2])}
          </div>
          <p className="text-center text-xs text-text-dim">Battery {s.battery ? "on" : "off"} · Starter {s.start ? "held" : "released"}</p>
        </section>
        <div className="flex items-end gap-2 border-t border-border pt-3">
          <label className="min-w-0 flex-1 text-sm">Callsign
            <input className="mt-1 block min-h-[44px] w-full rounded border border-border-strong bg-surface px-2 text-base"
              placeholder="N734KT" autoComplete="off" />
          </label>
          <button type="button" className={key + " px-3"} onClick={() => guide.current?.showModal()}>Key guide</button>
        </div>
        <p className="text-xs leading-relaxed text-text-dim">Hold to steer, brake or look. Drag the yoke or use arrow keys. Typing pauses control.</p>
        <dialog ref={guide} aria-labelledby="guide-title" className="m-auto max-w-[90vw] space-y-3 rounded-lg border border-border-strong bg-surface p-4 text-sm text-text backdrop:bg-black/70">
          <h2 id="guide-title" className="font-medium">Key guide</h2>
          <p>Focus a control. Hold Space to press it. Use B to brake, Q and E to look, V to reset and P to pause.</p>
          <p>Left and right arrows steer. On the yoke, arrows control pitch and roll.</p>
          <button className={key} onClick={() => guide.current?.close()}>Close guide</button>
        </dialog>
      </div>
    </main>
  );
}

const viewport = document.createElement("meta");
viewport.name = "viewport";
viewport.content = "width=device-width,initial-scale=1";
document.head.append(viewport);
createRoot(document.getElementById("fixture")!).render(<Bench />);

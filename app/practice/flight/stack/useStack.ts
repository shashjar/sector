import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DialId, InstrumentCommand, KeyId } from "@/lib/practice/flight/indications";
import type { PanelReading } from "@/lib/practice/flight/interior/panel";
import { turning, type FrequencyId, type StackPaint, type StackReading } from "@/lib/practice/flight/stack";
import type { StackContact } from "@/lib/practice/flight/stack/contact";

export type StackConnection = Readonly<{
  reading: StackReading;
  enqueue: (command: InstrumentCommand) => boolean;
  edit?: (id: FrequencyId) => void;
  transmitHint?: string;
}>;
type Lifetime = Readonly<{ signal: AbortSignal; pause: () => void }>;
type Surface = HTMLCanvasElement;
type Recheck = (x: number, y: number) => StackContact | "waiting" | null;
type ControlId = DialId | KeyId;
export type StackBinding = Readonly<{
  paint: StackPaint;
  panel: PanelReading;
  active: boolean;
  selected: ControlId | null;
  waiting: boolean;
  wait: (value: boolean) => void;
  start: (event: ReactPointerEvent<Surface>, hit: StackContact, again: Recheck) => void;
  cancel: () => void;
  command: (action: InstrumentCommand) => void;
  edit?: StackConnection["edit"];
}>;

function stableRect(a: DOMRect, b: DOMRect) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

// Only transient travel belongs here. The host receives SEC-059 actions and
// gives us back the committed reading. Never predict a change on the glass.
export function useStack(
  connection: StackConnection | undefined, panel: PanelReading, input: Lifetime | null,
): StackBinding | undefined {
  const [selected, select] = useState<ControlId | null>(null);
  const [pressed, depress] = useState<KeyId | null>(null);
  const [waiting, warn] = useState(false);
  const owner = useRef<AbortController | null>(null);
  const pulse = useRef<number | null>(null);
  const cancel = useCallback(() => {
    owner.current?.abort();
    owner.current = null;
    if (pulse.current !== null) cancelAnimationFrame(pulse.current);
    pulse.current = null;
    depress(null);
    warn(false);
  }, []);

  const signal = input?.signal;
  const power = connection?.reading.avionics;
  useLayoutEffect(() => {
    if (!signal || power === undefined) return;
    function hidden() { if (document.hidden) cancel(); }
    signal.addEventListener("abort", cancel, { once: true });
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      signal.removeEventListener("abort", cancel);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", hidden);
      cancel();
    };
  }, [signal, power, cancel]);

  if (!connection) return;
  const { reading, enqueue, edit } = connection;
  function send(action: InstrumentCommand) {
    if (!input || input.signal.aborted || document.hidden) return false;
    if (enqueue(action)) return true;
    cancel();
    input.pause();
    return false;
  }

  function command(action: InstrumentCommand) {
    cancel();
    if (!send(action)) return;
    if (action.kind === "turn" || action.kind === "press") select(action.id);
    if (action.kind === "press" && !input?.signal.aborted) {
      // Request the same brief travel for a tap or accessible activation.
      // A slow renderer can discard the pulse after the key is released.
      depress(action.id);
      pulse.current = requestAnimationFrame(() => {
        pulse.current = requestAnimationFrame(cancel);
      });
    }
  }

  function start(event: ReactPointerEvent<Surface>, hit: StackContact, again: Recheck) {
    if (!input || input.signal.aborted || document.hidden || owner.current) return;
    cancel();
    const canvas = event.currentTarget, pointer = event.pointerId;
    try {
      canvas.setPointerCapture(pointer);
    } catch {
      return;
    }
    if (!canvas.hasPointerCapture(pointer)) return;
    select(hit.id);
    const bounds = canvas.getBoundingClientRect();
    const capture = new AbortController();
    owner.current = capture;
    const options = { signal: capture.signal };
    const turn = hit.kind === "dial" ? turning(hit.id, reading.positions[hit.id], hit.initial) : null;
    if (hit.kind === "key") depress(hit.id);
    function track(e: PointerEvent) {
      if (capture.signal.aborted || e.pointerId !== pointer) return;
      if (e.type === "pointercancel" || e.type === "lostpointercapture" ||
        !canvas.isConnected || !stableRect(bounds, canvas.getBoundingClientRect())) return cancel();
      if (hit.kind === "key") {
        if (!hit.inside(e.clientX, e.clientY)) return cancel();
        if (e.type !== "pointerup") return;
        // Pressing moves the cap 2 mm and can itself queue a redraw. A
        // camera or layout change cancels the grip separately, so the
        // frozen original footprint is valid while this draw is pending.
        const current = again(e.clientX, e.clientY);
        if (current !== "waiting" && current?.id !== hit.id) return cancel();
        command({ kind: "press", id: hit.id });
      } else {
        for (const step of turn!(hit.bearing(e.clientX, e.clientY))) {
          if (capture.signal.aborted || !send(step)) return;
        }
        if (e.type === "pointerup") cancel();
      }
    }
    capture.signal.addEventListener("abort", () => {
      if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    });
    canvas.addEventListener("pointermove", track, options);
    canvas.addEventListener("pointerup", track, options);
    canvas.addEventListener("pointercancel", track, options);
    canvas.addEventListener("lostpointercapture", track, options);
    canvas.addEventListener("webglcontextlost", () => {
      cancel();
      input?.pause();
    }, options);
  }

  return {
    paint: { positions: reading.positions, selector: reading.selector, avionics: reading.avionics, pressed },
    panel, selected, active: !!input && !input.signal.aborted, cancel, start, command,
    waiting, wait: value => { if (!owner.current) warn(value); },
    edit: edit ? id => { cancel(); edit(id); } : undefined,
  };
}

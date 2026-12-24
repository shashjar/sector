import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { limitLook, viewport, type Body, type Look } from "@/lib/practice/flight/projection";

type Controls = {
  look: Look;
  setLook: (next: Look) => void;
  recenter: () => void;
  tap?: (x: number, y: number) => void;
};

export function direction(look: Look) {
  const angle = (d: number, negative: string, positive: string, zero: string) =>
    d === 0 ? zero : Number(Math.abs(d).toFixed(1)) + "° " + (d < 0 ? negative : positive);
  return angle(look.yawDeg, "left", "right", "Ahead") + ", " + angle(look.downDeg, "up", "down", "level") + ".";
}

// Attach to the view alone. Typing a call, operating a button or moving an
// instrument control must never turn the pilot's head.
export function useGaze({ look, setLook, recenter, tap }: Controls, signal?: AbortSignal, focalPx?: number, magnification = 1) {
  const drag = useRef<{ id: number; x: number; y: number; start: Look; moved: boolean } | null>(null);
  function release() { drag.current = null; }
  useEffect(() => {
    signal?.addEventListener("abort", release);
    window.addEventListener("blur", release);
    return () => {
      release();
      signal?.removeEventListener("abort", release);
      window.removeEventListener("blur", release);
    };
  }, [signal]);
  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || signal?.aborted) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: look, moved: false };
  }
  function onPointerMove(event: PointerEvent) {
    const move = drag.current;
    if (move?.id !== event.pointerId || signal?.aborted) return;
    if (!move.moved && Math.hypot(move.x - event.clientX, move.y - event.clientY) <= 3) return;
    move.moved = true;
    const { clientWidth, clientHeight } = event.currentTarget;
    if (!clientWidth || !clientHeight) return release();
    const focal = focalPx ?? (magnification > 1 && viewport(clientWidth, clientHeight).focal * magnification);
    const scale = focal ? 180 / (Math.PI * focal) : 130 / clientWidth;
    setLook(limitLook({ ...move.start,
      yawDeg: move.start.yawDeg + (move.x - event.clientX) * scale,
      downDeg: move.start.downDeg + (move.y - event.clientY) * scale,
    }));
  }
  function onPointerUp(event: PointerEvent) {
    const move = drag.current;
    if (move?.id !== event.pointerId) return;
    release();
    if (!move.moved && !signal?.aborted && Math.hypot(move.x - event.clientX, move.y - event.clientY) <= 3) {
      tap?.(event.clientX, event.clientY);
    }
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || signal?.aborted) return;
    const x = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const y = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    const z = Number(event.key === "PageUp") - Number(event.key === "PageDown");
    if (!x && !y && !z && event.key !== "Home") return;
    event.preventDefault();
    if (event.key === "Home") return recenter();
    const [f, r, u] = look.eyeM;
    if (event.shiftKey || z) {
      setLook(limitLook({ ...look, eyeM: [f + z / 100, r + x / 100, u - y / 100] }));
    } else {
      const step = focalPx || magnification >= 16 ? 0.5 : magnification > 1 ? 1 : 5;
      setLook(limitLook({ ...look, yawDeg: look.yawDeg + step * x, downDeg: look.downDeg + step * y }));
    }
  }
  return {
    onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture: release,
    onPointerCancel: release, onBlur: release, onKeyDown,
  };
}

const button = "min-h-11 rounded-md border border-transparent px-1 text-sm font-medium tabular-nums hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-accent-wash aria-pressed:text-accent-bright sm:px-3";
const adjustments = [["Fore / aft", -60, 90], ["Left / right", -390, -150], ["Height", 1620, 1780]] as const;

export function EyePosition({ look, setLook }: Pick<Controls, "look" | "setLook">) {
  function move(index: number, mm: number) {
    const [f, r, u] = look.eyeM;
    const eye: Body = [index === 0 ? mm / 1000 : f, index === 1 ? mm / 1000 : r, index === 2 ? mm / 1000 : u];
    setLook(limitLook({ ...look, eyeM: eye }));
  }
  return (
    <div role="group" aria-label="Eye position" className="mx-auto grid max-w-xl gap-x-4 border-t border-border px-3 text-sm sm:grid-cols-3">
      {adjustments.map(([title, min, max], index) => (
        <label key={title} className="flex min-w-0 items-center justify-between gap-2 sm:block">
          {title}
          <input className="h-11 w-1/2 accent-accent sm:block sm:w-full" type="range" min={min} max={max}
            value={Math.round(look.eyeM[index] * 1000)} onChange={e => move(index, e.currentTarget.valueAsNumber)} />
        </label>
      ))}
    </div>
  );
}

export function LookControls({ look, setLook, recenter, zoom, toggleZoom }: Controls & {
  zoom: boolean;
  toggleZoom: () => void;
}) {
  const [adjusting, adjust] = useState(false);
  const glance = (yawDeg: number) => setLook({ ...look, yawDeg, downDeg: 0 });
  return (
    <div className="bg-surface text-text">
      <div role="group" aria-label="Look around" className="flex flex-wrap items-center justify-center gap-1 border-t border-border p-1">
        <button className={button} type="button" onClick={() => glance(-75)}>← Left</button>
        <button className={button + " bg-surface-2"} type="button" onClick={recenter}>Recenter</button>
        <button className={button} type="button" onClick={() => glance(75)}>Right →</button>
        <span aria-hidden="true" className="mx-2 hidden h-5 w-px bg-border-strong sm:block" />
        <button className={button + " min-w-11"} type="button" aria-pressed={zoom} aria-label="4× magnification" onClick={toggleZoom}>4×</button>
        <button className={button + " min-w-11"} type="button" aria-expanded={adjusting} onClick={() => adjust(!adjusting)}>Seat</button>
      </div>
      {adjusting && <EyePosition look={look} setLook={setLook} />}
    </div>
  );
}

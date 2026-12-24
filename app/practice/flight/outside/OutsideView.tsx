"use client";

import { useEffect, useId, useRef, useState } from "react";
import { forward, type Look, type Pose } from "@/lib/practice/flight/projection";
import type { Weather } from "@/lib/practice/flight/weather";
import { direction, LookControls, useGaze } from "./controls";
import { mountSeat, sameLens, type SeatReading } from "./renderer";

type Snapshot = Readonly<{ pose: Pose; weather: Weather; review?: boolean }>;

// Private adapter. The caller owns the pose and lifecycle. Rehearsal steps,
// motion and aircraft controls are never advanced from a view event.
export default function OutsideView({ pose, weather, review, signal }: Snapshot & { signal?: AbortSignal }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountSeat> | null>(null);
  const [look, setLook] = useState<Look>(forward);
  const [zoom, magnify] = useState(false);
  const [reading, setReading] = useState<SeatReading>({ look, magnification: 1, text: "Preparing the view…", visible: false, review: false });
  // Scanning again after review cannot reveal the previous frame's labels,
  // even for a single React render before the next animation frame.
  const magnification = zoom ? 4 : 1;
  const text = reading.review === !!review && sameLens(reading, { look, magnification }) ? reading.text : "Updating view…";
  const instructions = useId(), description = useId();
  function recenter() { setLook(forward); magnify(false); }
  const controls = { look, setLook, recenter };
  const gaze = useGaze(controls, signal);

  useEffect(() => {
    const mounted = mountSeat(canvas.current!, reading => setReading(previous =>
      previous.text === reading.text && previous.visible === reading.visible && previous.review === reading.review && sameLens(previous, reading)
        ? previous : reading));
    scene.current = mounted;
    return () => { mounted.dispose(); scene.current = null; };
  }, []);
  useEffect(() => {
    scene.current?.show({ pose, look, magnification, weather, review });
  }, [pose, look, magnification, weather, review]);

  return (
    <section aria-label="Outside view" className="bg-bg text-text">
      <div className="grid items-center focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-accent">
        <canvas ref={canvas} {...gaze} tabIndex={0} aria-label="Look outside" aria-describedby={instructions + " " + description}
          className="col-start-1 row-start-1 block h-[clamp(180px,calc(100dvh-9rem),68vw)] w-full min-w-0 touch-none outline-none max-sm:h-[min(58dvh,150vw)]"
          style={{ opacity: reading.visible ? 1 : 0 }} />
        {!reading.visible && <p className="pointer-events-none col-start-1 row-start-1 mx-auto max-w-md p-4 text-sm" role="status">{text}</p>}
      </div>
      <LookControls {...controls} zoom={zoom} toggleZoom={() => magnify(!zoom)} />
      <details className="border-t border-border bg-surface px-3 pb-1 text-sm text-text-dim">
        <summary className="min-h-11 cursor-pointer content-center">{review ? "Review the view" : "View description and controls"}</summary>
        <p id={description} className="pb-2 text-text">
          {direction(look)} {text}
        </p>
        <p id={instructions} className="pb-2">
          Drag or use the arrows to look around. Shift with arrows moves your head. Page Up and Page Down move you forward and back. Home recenters.
        </p>
      </details>
    </section>
  );
}

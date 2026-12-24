"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { forward, setCabinCamera, setCamera, viewport, type Look, type Pose } from "@/lib/practice/flight/projection";
import { sightLimit, type Weather } from "@/lib/practice/flight/weather";
import { LookControls, useGaze } from "./controls";
import { describe } from "./describe";
import { createShell } from "./shell";
import { createOutside } from "./world";

type Snapshot = Readonly<{ pose: Pose; weather: Weather; review?: boolean }>;
type Frame = Snapshot & { look: Look; zoom: boolean };
type Reading = { text: string; visible: boolean; review: boolean };

function mount(canvas: HTMLCanvasElement, update: (reading: Reading) => void) {
  const camera = new PerspectiveCamera(), cabin = new PerspectiveCamera();
  const shell = createShell();
  const interior = new Scene().add(shell);
  let renderer: WebGLRenderer | undefined, outside: ReturnType<typeof createOutside> | undefined;
  try {
    const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (context) {
      renderer = new WebGLRenderer({ canvas, context });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      renderer.setClearColor(0x070a0e);
      renderer.autoClear = false;
      renderer.debug.onShaderError = () => { throw new Error("Field shader unavailable"); };
      outside = createOutside();
    }
  } catch {
    renderer?.dispose();
    renderer = undefined;
  }

  let pending: number | undefined;
  let snapshot: Frame | undefined;
  let disabled = !renderer;
  const fallback = "3D view unavailable. ";
  function render() {
    pending = undefined;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!snapshot || !w || !h) return;
    const { pose, look, weather, review, zoom } = snapshot;
    const area = viewport(w, h);
    if (zoom) area.focal *= 4;
    setCamera(camera, pose, look, area);
    setCabinCamera(cabin, look, area);
    const reason = sightLimit(weather, 0, camera.position.y, camera.position.y);
    if (reason !== "possible" || weather.view.kind !== "daylight" || !weather.view.rangeM) {
      update({ text: reason === "unsupported" ? "This view requires daylight." : "No outside view in these conditions.",
        visible: false, review: !!review });
      return;
    }
    if (!disabled && renderer && outside) {
      try {
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
          renderer.setSize(w, h, false);
        }
        renderer.setViewport(area.left, area.top, area.width, area.height);
        outside.update(weather);
        renderer.clear();
        renderer.render(outside.scene, camera);
        renderer.clearDepth();
        renderer.render(interior, cabin);
      } catch {
        disabled = true;
      }
    }
    const text = (disabled ? fallback : "") + describe(weather, area, camera, cabin, shell, !!review);
    update({ text, visible: !disabled, review: !!review });
  }

  function schedule() {
    if (pending === undefined) pending = requestAnimationFrame(render);
  }
  function lost() {
    disabled = true;
    schedule();
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", lost);
  return {
    show(frame: Frame) { snapshot = frame; schedule(); },
    dispose() {
      if (pending !== undefined) cancelAnimationFrame(pending);
      canvas.removeEventListener("webglcontextlost", lost);
      observer.disconnect();
      shell.geometry.dispose();
      shell.material.dispose();
      outside?.dispose();
      renderer?.dispose();
      // React can run a fresh effect against the same mounted canvas.
      // Release the context itself only on a real detach.
      if (renderer && !canvas.isConnected && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}

// Private adapter. The caller owns the pose and lifecycle. Rehearsal steps,
// motion and aircraft controls are never advanced from a view event.
export default function OutsideView({ pose, weather, review, signal }: Snapshot & { signal?: AbortSignal }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mount> | null>(null);
  const [look, setLook] = useState<Look>(forward);
  const [zoom, magnify] = useState(false);
  const [reading, setReading] = useState<Reading>({ text: "Preparing the view…", visible: false, review: false });
  // Scanning again after review cannot reveal the previous frame's labels,
  // even for a single React render before the next animation frame.
  const text = reading.review === !!review ? reading.text : "Updating view…";
  const instructions = useId(), description = useId();
  function recenter() { setLook(forward); magnify(false); }
  const controls = { look, setLook, recenter };
  const gaze = useGaze(controls, signal);

  useEffect(() => {
    const mounted = mount(canvas.current!, reading => setReading(previous =>
      previous.text === reading.text && previous.visible === reading.visible && previous.review === reading.review
        ? previous : reading));
    scene.current = mounted;
    return () => { mounted.dispose(); scene.current = null; };
  }, []);
  useEffect(() => {
    scene.current?.show({ pose, look, zoom, weather, review });
  }, [pose, look, zoom, weather, review]);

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
          {look.yawDeg ? Math.round(Math.abs(look.yawDeg)) + "° " + (look.yawDeg < 0 ? "left" : "right") : "Ahead"},
          {" "}{look.downDeg ? Math.round(Math.abs(look.downDeg)) + "° " + (look.downDeg < 0 ? "up" : "down") : "level"}.
          {" "}{text}
        </p>
        <p id={instructions} className="pb-2">
          Drag or use the arrows to look around. Shift with arrows moves your head. Page Up and Page Down move you forward and back. Home recenters.
        </p>
      </details>
    </section>
  );
}

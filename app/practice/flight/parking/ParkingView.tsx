import { useEffect, useRef, useState } from "react";
import type { ParkingSeat } from "@/lib/practice/flight/parking";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { forward, scan } from "@/lib/practice/flight/projection";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { SurfaceInset } from "./SurfaceInset";
import { mountSeat, type SeatReading } from "../outside/renderer";

type View = "Forward" | "Panel" | "Diagram";
const ahead = { ...forward, downDeg: 6 };

function AircraftView({ seat, view }: { seat: SeatSnapshot; view: View }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof mountSeat<DeckFrame>> | null>(null);
  const [reading, setReading] = useState<SeatReading | null>(null);
  useEffect(() => {
    const scene = mountSeat<DeckFrame>(canvas.current!, setReading, installCabin);
    renderer.current = scene;
    return () => { scene.dispose(); renderer.current = null; };
  }, []);
  // Keep one cabin through the decision sequence. A hidden diagram
  // interval sends no frames and reopening uses the latest committed pose.
  useEffect(() => {
    if (view !== "Diagram") renderer.current?.show({ ...seat, look: view === "Panel" ? scan : ahead });
  }, [view, seat]);
  return <div hidden={view === "Diagram"} className="relative">
    <canvas ref={canvas} className="block aspect-video w-full" role="img" aria-label={reading?.text ?? "Trainer A left seat"} />
    {reading?.visible === false &&
      <p className="absolute inset-0 grid place-items-center bg-surface-2 p-5 text-sm">3D unavailable. Choose Diagram or use the text cues.</p>}
  </div>;
}

function initialView(state: ParkingSeat): View {
  if (!state.cockpit || state.end) return "Diagram";
  if (state.phase === "shutdown") return "Panel";
  return ["rollout", "delta", "missed", "echo"].includes(state.phase) ? "Forward" : "Diagram";
}

export function ParkingView({ state }: { state: ParkingSeat }) {
  const [choice, setChoice] = useState<{ phase: string; view: View } | null>(null);
  const phase = state.end ?? state.phase;
  const view = choice?.phase === phase ? choice.view : initialView(state);
  return <figure>
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      {state.cockpit && <AircraftView seat={state.cockpit} view={view} />}
      {(view === "Diagram" || !state.cockpit) && <SurfaceInset surface={state.surface}
        boundary={state.phase === "boundary"} turn={state.phase === "turn"} />}
    </div>
    <div role="group" aria-label="Inspect the airplane" className="grid grid-cols-3 gap-1">
      {(["Forward", "Panel", "Diagram"] as const).map(label =>
        <button key={label} type="button" aria-pressed={view === label} onClick={() => setChoice({ phase, view: label })}
          disabled={!state.cockpit && label !== "Diagram"}
          className="min-h-11 border-b-2 border-transparent text-sm text-text-dim hover:text-text aria-pressed:border-accent-bright aria-pressed:text-text">
          {label}
        </button>)}
    </div>
  </figure>;
}

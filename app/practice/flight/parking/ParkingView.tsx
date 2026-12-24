import { useEffect, useId, useRef, useState } from "react";
import { field, trainer } from "@/lib/practice/flight/fixtures/localLesson";
import type { ParkingSeat } from "@/lib/practice/flight/parking";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { forward, scan } from "@/lib/practice/flight/projection";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { pathOf } from "../outside/ground";
import { mountSeat, type SeatReading } from "../outside/renderer";

type View = "Forward" | "Panel" | "Diagram";
const ahead = { ...forward, downDeg: 6 };
const { links, holds, strips } = field;
const paving = [links.d27, links.e27, links.dF, links.eF, links.fDE, links.fHome, links.a1]
  .map(link => "M" + pathOf(link).map(([x, y]) => x + " " + -y).join("L")).join(" ");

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

// Local north-up diagram, one unit per meter. The aircraft and box stay at
// true scale. The hold line belongs to the field, independent of permits.
function Detail({ state }: { state: ParkingSeat }) {
  const grid = useId();
  const { surface, phase } = state;
  const { eastM: e, northM: n } = surface;
  const width = phase === "boundary" ? 54 : 112;
  const height = width * 9 / 16;
  const x = e - width / 2 - (phase === "turn" ? 11 : 0);
  const y = -n - height / 2 - (phase === "turn" ? -7 : 0);
  const scale = width / 100;
  const [west, south, east, north] = strips.p27.protected;
  return <svg viewBox={[x, y, width, height].join(" ")} className="block w-full bg-[#122b32] font-mono"
    role="img" aria-label="North up, with the full aircraft footprint outlined. The shaded band is protected runway.">
    <defs>
      <pattern id={grid} width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M0 10V0H10" stroke="#315058" strokeWidth=".18" fill="none" />
      </pattern>
    </defs>
    <rect x={x} y={y} width={width} height={height} fill={`url(#${grid})`} />
    <path d={paving} stroke="#53666e" strokeWidth={field.taxiwayWidthM} fill="none" />
    <path d="M-638 246H-600L-588 258V276H-638Z" fill="#53666e" />
    <path d="M-900 0H900" stroke="#172229" strokeWidth={strips.p27.widthM} />
    <path d="M-900 0H900" stroke="#e9e9e0" strokeWidth=".4" strokeDasharray="14 10" />
    <path d={paving} stroke="#f4c85a" strokeWidth=".33" fill="none" />
    <rect x={west} y={-north} width={east - west} height={north - south}
      fill="#e86846" fillOpacity=".13" stroke="#ffa88c" strokeWidth=".25" strokeDasharray="1 1" />
    {(["d27", "e27"] as const).map(id => {
      const [center, line] = holds[id].line;
      return <g key={id} transform={`translate(${center} ${-line})`}>
        <g fill="none" stroke="#ffe58e" strokeWidth=".20">
          <path d="M-8 .2H8M-8 .65H8" />
          <path d="M-8 -.2H8M-8 -.65H8" strokeDasharray="1.2 .7" />
        </g>
        <g transform={`translate(-14 -7) scale(${scale})`}>
          <text textAnchor="middle" y="1" fontSize="4" fill="#ffc6af">27</text>
          <text textAnchor="middle" y="5" fontSize="3" fill="#ffc6af">ZONE</text>
        </g>
        <text x="12" y="7" fill="#ffe590" fontSize={4.5 * scale}>{id === "d27" ? "D" : "E"}</text>
      </g>;
    })}
    {[-282, -650].map(at =>
      <text key={at} x={at} y="154" fontSize="4.5" fill="#ffe590">F</text>)}
    <text x="-622" y="242" fontSize="4.25" textAnchor="middle" fill="#dbe9ef">WEST RAMP</text>
    <g transform={`translate(${e} ${-n}) rotate(${surface.headingTrueDeg})`}>
      <rect x={-trainer.halfSpanM} y={-trainer.noseM} width={trainer.halfSpanM * 2} height={trainer.noseM + trainer.tailM}
        stroke="#b9f6ff" strokeWidth=".26" strokeDasharray="1 .5" fill="none" />
      <path fill="#b9f6ff" stroke="#0c1922" strokeWidth=".25"
        d="M-.6 -1.3Q0 -2.35 .6 -1.3L.7 -.45L5.4 -.3V.9L.7 1.16L.2 4.8L1.7 5.26V5.88L.15 5.74L0 6.2
           L-.15 5.74L-1.7 5.88V5.26L-.2 4.8L-.7 1.16L-5.4 .9V-.3L-.7 -.45Z" />
    </g>
    <g fill="#dbe7ee" fontSize={3.5 * scale} transform={`translate(${x} ${y})`}>
      <g transform={`scale(${scale})`}>
        <path d="M5 3L7 9L5 8L3 9Z" /><text x="5" y="13" fontSize="3.5" textAnchor="middle">N</text>
      </g>
      <path d={`M${width - 10 - 13 * scale} ${height - 5 * scale}v${scale}h10v-${scale}`} fill="none" stroke="#dbe7ee" strokeWidth={scale * 0.35} />
      <text x={width - 3 * scale} y={height - 3 * scale} textAnchor="end">10 m</text>
    </g>
  </svg>;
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
      {(view === "Diagram" || !state.cockpit) && <Detail state={state} />}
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

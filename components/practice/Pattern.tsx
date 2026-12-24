import { useId, useImperativeHandle, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { PatternLeg } from "@/lib/practice/lesson";
import type { Sketch } from "@/lib/practice/timeline";

type Point = Sketch["start"];
const runway30: Point = [245, 269];
const departure: Point = [92, 116];
const crosswind: Point = [188, 22];
const downwind: Point = [407, 241];
const base: Point = [311, 335];

// North up. An intentionally schematic exercise, without a map scale or
// geographic coordinates. All turns are to the right in this scenario.
export const legs: Record<PatternLeg, { start: Point; end: Point; name: string }> = {
  departure: { start: runway30, end: departure, name: "Departure" },
  crosswind: { start: departure, end: crosswind, name: "Right crosswind" },
  downwind: { start: crosswind, end: downwind, name: "Right downwind" },
  base: { start: downwind, end: base, name: "Right base" },
  final: { start: base, end: runway30, name: "Final" },
  "go-around": { start: base, end: departure, name: "Go-around" },
};

const path = (points: Point[]) => points.map((p) => p.join(",")).join(" ");

function Plane({ at, angle, color = "#ffbb33" }: { at: Point; angle: number; color?: string }) {
  return (
    <path
      transform={`translate(${at}) rotate(${angle})`}
      d="M0 -14Q2 -14 2 -7L2 -3L13 2V5L2 3L1 9L5 11V13L0 12L-5 13V11L-1 9L-2 3L-13 5V2L-2 -3L-2 -7Q-2 -14 0 -14"
      fill={color} stroke="#0d171c" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke"
    />
  );
}

function Field() {
  const grid = useId();
  return (
    <>
      <defs>
        <pattern id={grid} width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 24V0H24" fill="none" stroke="#7398ac" strokeWidth="0.75" opacity=".25" />
        </pattern>
      </defs>
      <rect width="480" height="360" fill="#102630" />
      <g fill="#18252c" stroke="#375366" strokeWidth="1">
        <path d="M-5 10L40 0L132 72L128 109L190 154L193 179L268 240L287 226L334 292L353 294L416 365H-5Z" />
        <path d="M295 -10L275 67L319 111L404 118L409 158L491 211V-10Z" />
        <path d="M218 117L250 86L308 137L285 175L272 170ZM299 184L321 145L386 153L351 205L326 205Z" />
      </g>
      <g stroke="#4a5d62" fill="none" opacity=".55">
        <path d="M-4 131L77 193Q148 268 210 360M-4 139L70 198Q143 273 202 360" strokeWidth="2.5" />
        <path d="M0 266L77 193L132 150M28 360L140 263L203 205M10 214L137 364M48 228L158 360M-2 240L102 360M-2 332L94 247" />
      </g>
      <rect width="480" height="360" fill={`url(#${grid})`} />
      <g transform="translate(200 224) rotate(-45)" strokeLinejoin="round">
        <path d="M-4 -64H-22V64H-4M-22 0H-5M-4 -40H17V39H-5" fill="none" stroke="#80969c" strokeWidth="4" />
        <path d="M-4 -64H-22V64H-4M-22 0H-5M-4 -40H17V39H-5" fill="none" stroke="#1f2b31" strokeWidth="2" />
        <rect x="-9" y="-65" width="18" height="130" fill="#081018" stroke="#cedde3" strokeWidth="1.5" />
        <path d="M0 -42V42" stroke="#cedde3" strokeWidth="1.5" strokeDasharray="6 6" />
        <g fill="#fff" fontFamily="monospace" fontWeight="bold" fontSize="11" textAnchor="middle">
          <text y="60">30</text><text y="60" transform="rotate(180)">12</text>
        </g>
      </g>
      <g fontSize="11" letterSpacing="1.4" fill="#a0b6c2" fontFamily="monospace">
        <text x="20" y="22">KSQL</text>
        <text x="450" y="22">N</text>
        <path d="M453 28l-5 17 5-4 5 4z" fill="currentColor" />
        <text x="20" y="339">SCHEMATIC</text>
      </g>
    </>
  );
}

export function PatternPreview({ conflict = false }: { conflict?: boolean }) {
  const points = [runway30, departure, crosswind, downwind, base, runway30];
  return (
    <svg viewBox="0 0 480 360" className="w-full rounded-xl" role="img"
      aria-label={conflict ? "Simulated aircraft stopped on runway 30 ahead" : "Right traffic for runway 30, schematic"}>
      <Field />
      {conflict ? (
        <>
          <Plane at={base} angle={-45} />
          <Plane at={[208, 232]} angle={-45} color="#ff796f" />
          <circle cx="208" cy="232" r="23" fill="none" stroke="#ff796f" strokeDasharray="4 3" strokeWidth="2" />
          <text x="238" y="228" fill="#ff9990" fontSize="13">Piper · stopped</text>
        </>
      ) : (
        <>
          <polyline points={path(points)} stroke="#ffbb33" fill="none" strokeDasharray="5 6" strokeWidth="2" />
          <Plane at={[307, 141]} angle={135} />
          <text x="218" y="99" fill="#c2d5de" fontSize="12" transform="rotate(45 218 99)">Downwind</text>
        </>
      )}
    </svg>
  );
}

// The control, the arrow and the stroke all use the same north-up frame.
const directions: Array<[string, Point] | null> = [
  ["northwest", [-1, -1]], ["north", [0, -1]], ["northeast", [1, -1]],
  ["west", [-1, 0]], null, ["east", [1, 0]],
  ["southwest", [-1, 1]], ["south", [0, 1]], ["southeast", [1, 1]],
];

function SketchLines({ start, end, stroke, reveal }: Pick<Sketch, "start" | "end" | "stroke"> & { reveal: boolean }) {
  const marker = useId();
  return (
    <>
      <Field />
      <marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto">
        <path d="M0 0L10 5L0 10Z" fill="#82ebc4" />
      </marker>
      {stroke.length > 0 && <polyline points={path([start, ...stroke])} fill="none" strokeWidth="4" stroke="#ffbb33" strokeLinecap="round" strokeLinejoin="round" />}
      {reveal && <polyline points={path([start, end])} fill="none" stroke="#82ebc4" strokeWidth="4" strokeDasharray="8 5" markerEnd={`url(#${marker})`} />}
      <circle cx={start[0]} cy={start[1]} r="9" fill="#ffbb33" stroke="#070a0e" strokeWidth="3" />
    </>
  );
}

export function RecordedSketch({ sketch }: { sketch: Sketch }) {
  return (
    <figure className="max-w-sm">
      <svg viewBox="0 0 480 360" className="w-full rounded-lg" role="img" aria-label="Practice sketch, north up">
        <SketchLines {...sketch} reveal />
      </svg>
      <figcaption className="mt-2 text-xs">{sketch.stroke.length ? "Solid · your line" : "No line drawn"} · Dashed · {sketch.name}</figcaption>
    </figure>
  );
}

export function PatternSketch({ leg, reveal, onAttempt, strokeRef }: {
  leg: PatternLeg;
  reveal: boolean;
  onAttempt: (value: boolean) => void;
  strokeRef: RefObject<Point[] | null>;
}) {
  const { start, end, name } = legs[leg];
  const [stroke, setStroke] = useState<Point[]>([]);
  const pointer = useRef<number | null>(null);
  useImperativeHandle(strokeRef, () => stroke, [stroke]);

  function draw(event: PointerEvent<SVGSVGElement>, reset = false) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix || reveal || event.pointerId !== pointer.current) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const point: Point = [Math.max(0, Math.min(p.x, 480)), Math.max(0, Math.min(p.y, 360))];
    setStroke((prev) => reset ? [point] : [...prev.slice(-499), point]);
    onAttempt(Math.hypot(point[0] - start[0], point[1] - start[1]) > 12);
  }

  return (
    <>
      {!reveal && <p className="mb-[8px] text-sm text-text-dim">Draw from gold or choose a direction.</p>}
      <div className="grid grid-cols-1 items-center gap-[12px] @min-[440px]:grid-cols-[minmax(0,1fr)_min(11rem,220px)]">
        {/* Limit the 4:3 drawing area to 45% of screen height. Touch gestures
            over the map draw, so leave room beside it to scroll in landscape. */}
        <svg viewBox="0 0 480 360" role="img" aria-label="Draw from the gold dot, north up"
          className={`mx-auto w-full max-w-[60dvh] select-none rounded-lg ${reveal ? "" : "touch-none cursor-crosshair"}`}
          onPointerDown={(event) => {
            if (reveal || !event.isPrimary || event.button !== 0) return;
            pointer.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            draw(event, true);
          }}
          onPointerMove={draw}
          onLostPointerCapture={() => { pointer.current = null; }}
        >
          <SketchLines start={start} end={end} stroke={stroke} reveal={reveal} />
        </svg>
        {reveal ? (
          <p className="mt-2 flex flex-wrap gap-4 text-xs">
            <span className="text-accent-bright">Solid · your line</span>
            <span className="text-[#82ebc4]">Dashed · {name}</span>
          </p>
        ) : (
          <div role="group" aria-label="Sketch direction" className="mx-auto grid w-full max-w-[252px] grid-cols-3 gap-[6px]">
            {directions.map(direction => {
              if (!direction) return (
                <button key="clear" className="min-h-[44px] rounded text-xs text-accent-bright hover:bg-surface-2"
                  type="button" onClick={() => { setStroke([]); onAttempt(false); }}>Clear</button>
              );
              const [label, [dx, dy]] = direction;
              return (
                <button key={label} type="button" aria-label={`Draw ${label}`}
                  className="grid min-h-[44px] place-items-center rounded-lg border border-border-strong hover:bg-surface-2 active:bg-accent-wash"
                  onClick={() => {
                    const length = Math.min(115, dx > 0 ? 480 - start[0] : dx < 0 ? start[0] : 480,
                      dy > 0 ? 360 - start[1] : dy < 0 ? start[1] : 360);
                    setStroke([[start[0] + dx * length, start[1] + dy * length]]);
                    onAttempt(true);
                  }}>
                  <svg aria-hidden="true" className="size-[min(1.375rem,32px)]" viewBox="0 0 24 24">
                    <path d="M4 12h16m-7-7 7 7-7 7" transform={`rotate(${Math.atan2(dy, dx) * 180 / Math.PI} 12 12)`}
                      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

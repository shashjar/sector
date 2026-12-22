import type { Comparison } from "./entry";
import { bearing, decimal } from "./format";

type Point = [x: number, y: number];

function velocity(speed: number, direction: number): Point {
  const angle = direction * Math.PI / 180;
  return [speed * Math.sin(angle), -speed * Math.cos(angle)];
}

function Arrow({ from, to, color, dash, offset = [0, 0] }: {
  from: Point; to: Point; color: string; dash?: string; offset?: Point;
}) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length < 0.01) return null;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  return (
    <g transform={`translate(${from[0] + offset[0]} ${from[1] + offset[1]}) rotate(${angle})`}>
      <line x2={length} stroke={color} strokeWidth="2" strokeDasharray={dash} />
      <path d="M5 0 -5 -4 -5 4Z" fill={color} transform={`translate(${length * 0.55} 0) scale(${Math.min(1, length / 13)})`} />
    </g>
  );
}

// Velocities add head to tail. Fit all three points with one scale so angles
// and relative speeds survive changes in wind, direction and aspect ratio.
export function WindPlot({ check }: { check: Comparison }) {
  const { input, triangle: { values, crosswindKt } } = check;
  const air = velocity(input.tasKt, values.heading);
  const track = velocity(values.groundspeedKt, input.course);
  const xmin = Math.min(0, air[0], track[0]);
  const ymin = Math.min(0, air[1], track[1]);
  const width = Math.max(0, air[0], track[0]) - xmin;
  const height = Math.max(0, air[1], track[1]) - ymin;
  const scale = Math.min(220 / width, 126 / height);
  const project = ([x, y]: Point): Point => [134 + (x - xmin - width / 2) * scale, 89 + (y - ymin - height / 2) * scale];
  const start = project([0, 0]);
  const plane = project(air);
  const end = project(track);
  const parallel = Math.abs(crosswindKt) * scale < 6;
  const shift = parallel ? velocity(11, input.course + 90) : undefined;

  return (
    <figure className="rounded-xl border border-border bg-bg p-3">
      <svg viewBox="0 0 284 178" className="mx-auto block max-h-48 w-full" role="img"
        aria-label={`Wind triangle. True heading ${bearing(values.heading)} degrees. Course ${input.course} degrees true. Groundspeed ${decimal(values.groundspeedKt)} knots.`}>
        <g stroke="#232e38" strokeWidth="1">
          {Array.from({ length: 11 }, (_, i) => <line key={i} x1={17 + i * 25} x2={17 + i * 25} y1="14" y2="164" />)}
          {Array.from({ length: 7 }, (_, i) => <line key={i} x1="17" x2="267" y1={14 + i * 25} y2={14 + i * 25} />)}
        </g>
        <path d="M267 47V23m-4 7 4-7 4 7" stroke="#98a9b8" strokeWidth="1.5" fill="none" />
        <text x="267" y="15" fontSize="12" textAnchor="middle" fill="#c8d3dd">N</text>
        <Arrow from={start} to={plane} color="#66caff" />
        <Arrow from={plane} to={end} color="#d2a8ff" dash="2 3" offset={shift} />
        <Arrow from={start} to={end} color="#ffbb33" dash="7 3" offset={shift && [-shift[0], -shift[1]]} />
        <circle cx={start[0]} cy={start[1]} r="3" fill="#edf3f8" />
      </svg>
      <figcaption className="text-xs leading-relaxed text-text-dim">
        <div className="mb-2 flex flex-wrap justify-center gap-x-3 gap-y-1 font-medium">
          <span className="border-t-2 pt-1 text-[#66caff]">Airspeed</span>
          <span className="border-t-2 border-dotted pt-1 text-[#d2a8ff]">{input.windKt ? "Wind" : "Calm"}</span>
          <span className="border-t-2 border-dashed pt-1 text-accent-bright">Groundspeed</span>
        </div>
        Arrow lengths show speed.{" "}
        {input.windKt > 0 && "The wind arrow points downwind. "}
        {parallel && "Overlapping vectors are offset for clarity."}
      </figcaption>
    </figure>
  );
}

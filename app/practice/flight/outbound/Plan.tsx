import { memo, useId } from "react";
import { field } from "@/lib/practice/flight/fixtures/localLesson";

type Point = readonly [number, number];
const scale = 24 / 1852;
const project = ([east, north]: Point) => [342 + east * scale, 53 - north * scale] as const;
function rectangle([west, south, east, north]: readonly number[]) {
  const [x, y] = project([west, north]);
  return { x, y, width: (east - west) * scale, height: (north - south) * scale };
}
const { bridge, dam, quarry } = field.landmarks;
const [bx, by] = project(bridge);
const [dx, dy] = project(dam);
const [qx, qy] = project(quarry);
const [rx, ry] = project(field.ridge.center);

// A north-up study chart. There is deliberately no airplane input. Bearings
// are magnetic courses between points, independent of wind and bank.
export const Plan = memo(function Plan() {
  const id = useId();
  return <figure className="min-w-0">
    <svg viewBox="0 0 412 282" aria-hidden="true" className="w-full rounded-lg border border-[#294751] bg-[#0d2029]">
      <defs>
        <pattern id={id + "-grid"} width={24} height={24} x={6} y={5} patternUnits="userSpaceOnUse">
          <path d="M0 24V0H24" fill="none" stroke="#25404a" />
        </pattern>
        <pattern id={id + "-shelf"} width={8} height={8} patternUnits="userSpaceOnUse">
          <path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" stroke="#e2af6c" strokeWidth={1.2} />
        </pattern>
      </defs>
      <rect width={412} height={282} fill={"url(#" + id + "-grid)"} />
      <rect {...rectangle(field.practice.bounds)} stroke="#85c4a9" strokeDasharray="5 3" fill="#346759" fillOpacity={0.22} />
      <g fill="none" stroke="#4086a0" strokeLinejoin="round" strokeLinecap="round">
        <path d="M357 -13Q217 9 240 12L219 45L225 62L203 100L219 120L204 158L161 194L150 197" strokeWidth={3} />
        <path d="M150 197L138 206L120 203L102 235M120 205L126 232" strokeWidth={10} />
      </g>
      <circle cx={rx} cy={ry} r={field.ridge.radiusM * scale} stroke="#7d9e99" fill="#27403e" />
      <path d="M22 174l8 -12l8 12Z" stroke="#bcd2ca" fill="none" />
      <rect {...rectangle(field.shelf.bounds)} stroke="#f3bb70" fill={"url(#" + id + "-shelf)"} />
      <g fill="none" stroke="#bcdbd9" strokeWidth={1.9}>
        <path d="M329 53H355M342 64V42" strokeWidth={4} />
        <path d={`M${bx - 9} ${by}h18m-15 -4v8m12 -8v8M${dx - 5} ${dy - 6}l10 12`} />
        <path d={`M${qx - 7} ${qy - 3}l10 -4l6 7l-8 7l-8 -3Z`} />
      </g>
      <path d={`M342 53H${bx}L${dx} ${dy}`} stroke="#9cebf2" fill="none" strokeDasharray="6 3" strokeWidth={2} />
      <g fill="none" stroke="#d4fdff" strokeWidth={1.5}>
        <circle cx={bx} cy={by} r={11} />
        <circle cx={dx} cy={dy} r={10} />
        <path d="M281 48l-8 5l8 5M192 118l-7 6l-1 -10" />
        <path d="M383 245v-32l-5 10m5 -10l5 10M288 249v5h48v-5" />
      </g>
      <g fontSize={15} fontWeight={600} fill="#e0f0ef" textAnchor="middle" stroke="#0d2029" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">
        <text x={342} y={31}>Alder Bend</text>
        <text x={bx - 21} y={by + 4} textAnchor="end">Bridge</text>
        <text x={dx + 15} y={dy + 6} textAnchor="start">Dam</text>
        <text x={qx + 15} y={qy + 4} textAnchor="start">Quarry</text>
        <text x={rx} y={ry + 16} fontSize={13}>1,000</text>
        <text x={76} y={151} fill="#ffcf8c">Shelf</text>
        <text x={118} y={263} fill="#b6eacf">Practice area</text>
        <g fontWeight={500} fill="#abedf4" className="font-mono" fontSize={14}>
          <text x={284} y={75}>267°M · 5 NM</text>
          <text x={196} y={139} textAnchor="start">204°M</text>
          <text x={196} y={155} textAnchor="start">6.7 NM</text>
          <text x={383} y={205}>N</text>
          <text x={312} y={244}>2 NM</text>
        </g>
      </g>
    </svg>
    <figcaption className="mt-2 space-y-1.5 text-sm leading-5 text-text-dim">
      <p className="font-mono text-xs tracking-wide">Study chart · North up · 3°E · ft MSL</p>
      <p>Alder Bend to bridge, 267°M for 5 NM. Then 204°M for 6.7 NM to the dam. Allow for drift and the turn.</p>
      <p><span className="text-[#b6eacf]">Practice area</span> 2,000–4,500. Keep clear of the <span className="text-[#ffcf8c]">hatched shelf</span> from 3,500 through 4,500, including its edges.</p>
      <details>
        <summary className="cursor-pointer py-2 text-[#a8f4fb]">Distances from the field</summary>
        <p>All distances in NM. The area extends 6–12 west and 2–8 south. The shelf covers 10–12 west and 2–6 south. A ridge at 13 west, 5 south peaks at 1,000.</p>
        <p className="mt-2">Look for two bridge towers 5 west, the lake outlet 8 west and 6 south, and an open quarry 3 west and 4 south.</p>
      </details>
    </figcaption>
  </figure>;
});

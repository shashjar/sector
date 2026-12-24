import { memo } from "react";
import { field } from "@/lib/practice/flight/fixtures/localLesson";

// Static north-up reference. Only the published field, pattern and marks
// are inputs. The route and arrows cannot disclose the pilot's position.
const x = (m: number) => 140 + m * 88 / 1852;
const y = (m: number) => 62 - m * 88 / 1852;
const { pattern, elevationFtMsl, strips } = field;
const [west, east] = strips.p27.ends.map(end => x(end.threshold[0]));
const [north, south] = strips.p18.ends.map(end => y(end.threshold[1]));
const [middleX, downwind] = [x(pattern.midpoint[0]), y(pattern.midpoint[1])];
const abeam = x(pattern.abeam[0]);

export const PatternPlate = memo(function PatternPlate({ circuit }: { circuit?: boolean }) {
  return <figure>
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 font-medium">
      <h2>Alder Bend</h2>
      <span className="font-mono text-xs text-text-dim">EL {elevationFtMsl} ft · 3°E</span>
    </div>
    <svg viewBox="0 0 390 210" aria-hidden="true" className="w-full rounded-lg border border-[#294751] bg-[#0d2029]">
      <g stroke="#27404a" strokeWidth=".8">
        {[-1, 0, 1, 2].map(n => <path key={n} d={`M${x(n * 1852)} 0v210`} />)}
        <path d="M0 62h390M0 150h390" />
      </g>
      <g stroke="#a9c2cf" strokeWidth="10">
        <path d={`M${west} 62H${east}M140 ${north}V${south}`} />
      </g>
      <path d={`M${west} 62H${east}M140 ${north}V${south}`} stroke="#193340" strokeDasharray="5 4" />
      <g stroke="#96ebf3" fill="none" strokeWidth="2">
        {circuit && <>
          <path d="M68 62H44Q25 62 25 81V131Q25 150 44 150" strokeDasharray="7 4" />
          <path d="M18 99l7 12 7-12" />
        </>}
        <path d="M36 150H301Q316 150 316 135V77Q316 62 301 62H220" strokeDasharray="7 4" />
        <path d="M264 143l12 7-12 7M309 110l7-12 7 12M265 55l-12 7 12 7" />
      </g>
      {[middleX, abeam].map(cx => <g key={cx}>
        <path d={`M${cx} 73V${downwind}`} stroke="#ffcb77" strokeDasharray="2 4" />
        <circle cx={cx} cy={downwind} r="5" fill="#ffcb77" stroke="#0d2029" strokeWidth="2" />
      </g>)}
      <path d="M355 54V25l-5 12 5-4 5 4-5-12M278 182v5h88v-5" fill="none" stroke="#bbd6d9" strokeWidth="1.5" />
      <g fontSize="16" textAnchor="middle" fill="#e1eef1" stroke="#0d2029" strokeWidth="4" paintOrder="stroke">
        <text x={west - 16} y="68">09</text>
        <text x={east + 16} y="68">27</text>
        <text x="140" y="24">18</text>
        <text x="140" y={south + 22}>36</text>
        <text x="355" y="20">N</text>
        <text x="322" y="179">1 NM</text>
        <text x="260" y="43" fill="#a3eef2">Final</text>
        <text x="348" y="111" fill="#a3eef2">Base</text>
        <text x="71" y="136" fill="#a3eef2">Downwind</text>
        <text x={middleX} textAnchor="end" y="174" fill="#ffcf8c">Midfield</text>
        <text x={abeam - 14} textAnchor="start" y="174" fill="#ffcf8c">Abeam 27</text>
      </g>
    </svg>
    <figcaption className="mt-2 space-y-2 text-sm leading-5">
      <p className="text-xs text-text-dim">Study chart · North up · Schematic turns</p>
      {circuit ? <p>Runway 27 · 267°M. For left traffic, crosswind runs south and downwind runs east. Check Tower before turning.</p>
        : <p>Quarry is 3 NM west and 4 south of the field. From there, midfield on left downwind bears 042° magnetic, 4.2 NM away.</p>}
      <p>The modeled pattern is {pattern.altitudeFtMsl.toLocaleString("en-US")} ft MSL. Downwind runs east 1 NM south of 27. The crossing runway marks midfield. The 27 threshold is another 900 m east.</p>
      <p className="text-text-dim">Confirm the assigned entry and reporting point on Tower. The chart carries no clearance.</p>
    </figcaption>
  </figure>;
});

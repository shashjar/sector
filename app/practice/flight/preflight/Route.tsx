import { useId } from "react";
import { field, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { facts, mission } from "@/lib/practice/flight/preflight/lesson";
import { label } from "../../avionics/styles";

// North up. The legs connect reporting points, without assuming a clearance,
// climb profile or pattern entry. The adjacent text gives the complete brief.
function project([east, north]: Point) {
  return [355 + east * 29 / 1852, 42 - north * 29 / 1852];
}

export function Route() {
  const grid = useId(), arrow = useId();
  const { bridge, dam, quarry } = field.landmarks;
  const points = [project([0, 0]), project(bridge), project(dam), project(quarry), project(field.pattern.midpoint)];
  return (
    <figure className="overflow-hidden rounded-xl border border-border-strong bg-surface">
      <svg aria-hidden="true" viewBox="0 0 440 264" className="w-full bg-[#0e1821]">
        <defs>
          <pattern id={grid} width="29" height="29" x="7" y="13" patternUnits="userSpaceOnUse">
            <path d="M0 0H29M0 0V29" fill="none" stroke="#33454e" />
          </pattern>
          <marker id={arrow} orient="auto" viewBox="-6 -5 12 10" markerWidth="6" markerHeight="5">
            <path d="M-5 -5L6 0 -5 5 -2 0Z" fill="#ffbb33" />
          </marker>
        </defs>
        <rect width="440" height="264" fill={`url(#${grid})`} />
        <path d="M7 100H181V264H7Z" fill="#234546" fillOpacity=".35" stroke="#508786" strokeDasharray="4 4" />
        <path d="M200 -10C180 23 236 44 197 74S173 128 152 153 137 178 123 216"
          fill="none" stroke="#23465b" strokeWidth="8" />
        <path d="M123 216Q109 208 89 215L65 203 46 209 38 192 60 180 69 169 96 181 108 193 141 201Z" fill="#28536d" />
        <path d="M260 141L285 147 279 167 264 166 253 153Z" fill="#4e4941" stroke="#82786b" />
        <path d="M202 37V47M218 37V47" stroke="#adc1c8" strokeWidth="3" />
        <g fill="none" stroke="#ffbb33" strokeWidth="2.3">
          {points.slice(1).map(([x, y], index) => {
            const [a, b] = points[index];
            return <path key={index} d={`M${a} ${b}L${(x + a) / 2} ${(y + b) / 2} ${x} ${y}`}
              markerMid={`url(#${arrow})`} strokeDasharray={index === 3 ? "5 4" : undefined} />;
          })}
          {points.slice(1, 4).map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#0e1821" />)}
        </g>
        <g transform="translate(355 42)">
          <circle r="21" fill="#101e28" stroke="#96b8ce" />
          <path d="M-14 0H14M0 -10V10" stroke="white" strokeWidth="3.5" />
        </g>
        <g className="fill-[#e8f1f8] text-[17px] font-medium">
          <text x="210" y="25" textAnchor="middle">Bridge</text>
          <text x="123" y="243" textAnchor="middle">Practice lake</text>
          <text x="280" y="180">Quarry</text>
          <text x="430" y="103" textAnchor="end">Alder Bend</text>
        </g>
        <g className="fill-[#95c6cb] font-mono text-[13px]">
          <text x="25" y="125">PRACTICE AREA</text>
          <text x="30" y="25" textAnchor="middle">N</text>
          <path d="M30 31L24 53 30 48 36 53Z" />
          <text x="420" y="244" textAnchor="end">SKETCH ONLY</text>
        </g>
      </svg>
      <figcaption className="space-y-1 px-3 py-3 text-sm sm:px-4">
        <p className={label}>Planned route · Subject to clearance</p>
        <p>Out · {mission.stops.join(" → ")}</p>
        <p>Back · Quarry → Alder Bend → West ramp</p>
      </figcaption>
    </figure>
  );
}

export function FullReview() {
  return (
    <dl className="grid gap-x-6 gap-y-4 border-l-2 border-border-strong pl-3 text-sm leading-relaxed sm:grid-cols-2">
      <div><dt className="font-semibold text-white">Outbound · 1810Z target</dt>
        <dd>Request runway {facts.runway}. Bridge 5 NM west. Practice over the lake dam, 8 NM west and 6 south of the field. Aim for 3,000 ft MSL.</dd></div>
      <div><dt className="font-semibold text-white">Return · 1850Z target</dt>
        <dd>Quarry 5 NM southwest of the field. Request entry for left traffic south of 27, {facts.pattern.toLocaleString("en-US")} ft MSL. Reassess the plan if delayed.</dd></div>
      <div><dt className="font-semibold text-white">Practice limits</dt>
        <dd>Stay with the instructor, 2,000–4,500 ft MSL in the practice area. Avoid the northwest shelf from 3,500 ft MSL. End early if the workload exceeds the lesson.</dd></div>
      <div><dt className="font-semibold text-white">Conditions · 1800Z</dt>
        <dd>Field snapshot only. Altimeter {facts.pressure} inHg. No forecast, winds aloft, route reports or personal limits supplied. Recheck daylight and conditions before returning.</dd></div>
      <div><dt className="font-semibold text-white">Three aboard</dt>
        <dd>You, your instructor and one observer. No usable fuel check, burn, reserve, weight and balance or performance figures. A delay or diversion changes the fuel needed.</dd></div>
      <div><dt className="font-semibold text-white">If the plan changes</dt>
        <dd>Stay on the ground or rebrief with the instructor. Copper Lake is only a diversion idea. Its weather, distance and suitability are unknown.</dd></div>
    </dl>
  );
}

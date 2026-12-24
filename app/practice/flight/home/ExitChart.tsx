import { field } from "@/lib/practice/flight/fixtures/localLesson";
import type { Exit } from "@/lib/practice/flight/homePhase";
import type { SurfaceState } from "@/lib/practice/flight/surface";
import { pathOf } from "../outside/path";

const { links, holds, strips, points } = field;
const paths = [links.d27, links.e27, links.dF, links.eF, links.fDE, links.fHome, links.a1, links.x18, links.fork]
  .map(link => "M" + pathOf(link).map(([x, y]) => x + " " + -y).join("L")).join("");
const exits = [{ id: "D", ...holds.d27 }, { id: "E", ...holds.e27 }] as const;

export const nameOf = (exit: Exit) => exit === "D" ? "Delta" : "Echo";

// Show the west end at a common scale. Do not clamp an aircraft east of
// the inset to its edge or imply that a planned turn is a clearance.
export function ExitChart({ planned, surface }: { planned: Exit | null; surface?: SurfaceState }) {
  const inside = surface && surface.eastM <= 130 && surface.eastM >= -875;
  return <figure className="rounded-lg border border-[#38535c] bg-[#12292f] p-2">
    <figcaption className="flex flex-wrap justify-between gap-1 px-1 text-xs text-[#cee2e6]">
      <span>Alder Bend · West end</span><span>Training map</span>
    </figcaption>
    <svg className="block w-full font-mono" viewBox="-925 -126 1100 502" role="img"
      aria-label="North up. Landing west on Runway 27 crosses Runway 18 before Delta, then Echo. Both exit south onto Foxtrot. Foxtrot bends around to West ramp. Alpha continues east across Runway 18.">
      <g stroke="#60747a" fill="none">
        <path d={paths} strokeWidth={field.taxiwayWidthM * 1.5} />
        <path d={paths} stroke="#f4c86f" strokeWidth="3" />
      </g>
      <path d="M0 -130V380" stroke="#82939a" strokeWidth={strips.p18.widthM} />
      <path d="M-900 0H200" stroke="#82939a" strokeWidth={strips.p27.widthM} />
      <path d="M-880 0H176" stroke="#f4ede0" strokeDasharray="36 19" strokeWidth="3" />
      <g fontSize="45" textAnchor="middle">
        <g fill="#e3eff2">
          <text x="-418" y="-50">← RWY 27</text>
          <text x="70" y="-60">18</text>
          <text x="-839" y="-49" fontSize="39">N</text>
          <path d="M-839 -117l15 35 -15 -7 -15 7Z" />
        </g>
        {exits.map(({ id, line: [e, n] }) => <g transform={`translate(${e} ${-n})`} key={id}>
          <path d="M-25 0h50 M-25 8h50" stroke="#ffc984" strokeWidth="4" />
          <rect x="34" y="-22" width="61" height="56" rx="7" fill={planned === id ? "#94ecf0" : "#102126"}
            stroke={planned === id ? "#94ecf0" : "#d5a756"} strokeWidth="3" />
          <text x="65" y="21" fill={planned === id ? "#102126" : "#ffdb95"}>{id}</text>
        </g>)}
        <g fill="#ffdb95">
          <text x="-420" y="197">F</text>
          <text x="-284" y="319">A</text>
        </g>
        <g fill="#d8eef0" transform={`translate(${points.park[0]} ${-points.park[1]})`}>
          <rect x="-52" y="-28" width="111" height="56" rx="9" opacity=".35" />
          <text y="89">West ramp</text>
        </g>
      </g>
      {inside && <g transform={`translate(${surface.eastM} ${-surface.northM}) rotate(${surface.headingTrueDeg})`}>
        <circle r="34" fill="#082126" stroke="#9af6ff" strokeWidth="4" />
        <path d="M0 -26L20 19 0 12 -20 19Z" fill="#9af6ff" />
      </g>}
    </svg>
    <p className="px-1 text-xs leading-5 text-[#b0cbd0]">
      {surface && (inside ? "Arrow shows position only. " : "Outside this inset. ")}
      {planned ? nameOf(planned) + " planned. " : ""}Confirm taxi instructions by radio.
    </p>
  </figure>;
}

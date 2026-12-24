import { useId } from "react";
import { field, trainer } from "@/lib/practice/flight/fixtures/localLesson";
import type { SurfaceState } from "@/lib/practice/flight/surface";
import { pathOf } from "../outside/path";

const { links, holds, strips } = field;
const paving = [links.d27, links.e27, links.dF, links.eF, links.fDE, links.fHome, links.a1]
  .map(link => "M" + pathOf(link).map(([x, y]) => x + " " + -y).join("L")).join(" ");

// Local north-up diagram, one unit per meter. The aircraft and box stay at
// true scale. The hold line belongs to the field, independent of permits.
export function SurfaceInset({ surface, boundary = false, turn = false }: {
  surface: SurfaceState; boundary?: boolean; turn?: boolean;
}) {
  const grid = useId();
  const { eastM: e, northM: n } = surface;
  const width = boundary ? 54 : 112;
  const height = width * 9 / 16;
  const x = e - width / 2 - (turn ? 11 : 0);
  const y = -n - height / 2 - (turn ? -7 : 0);
  const scale = width / 100;
  const [west, south, east, north] = strips.p27.protected;
  const [left, bottom, right, top] = strips.p18.protected;
  return <svg viewBox={[x, y, width, height].join(" ")} className="block w-full bg-[#122b32] font-mono"
    role="img" aria-label="North up, with the full aircraft footprint outlined. Shaded areas mark protected runways.">
    <defs>
      <pattern id={grid} width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M0 10V0H10" stroke="#315058" strokeWidth=".18" fill="none" />
      </pattern>
    </defs>
    <rect x={x} y={y} width={width} height={height} fill={`url(#${grid})`} />
    <path d={paving} stroke="#53666e" strokeWidth={field.taxiwayWidthM} fill="none" />
    <path d="M-638 246H-600L-588 258V276H-638Z" fill="#53666e" />
    <path d="M0 -600V600" stroke="#172229" strokeWidth={strips.p18.widthM} />
    <rect x={left} y={-top} width={right - left} height={top - bottom}
      fill="#e86846" fillOpacity=".13" stroke="#ffa88c" strokeWidth=".25" strokeDasharray="1 1" />
    <path d="M-900 0H900" stroke="#172229" strokeWidth={strips.p27.widthM} />
    <path d="M-900 0H900" stroke="#e9e9e0" strokeWidth=".4" strokeDasharray="14 10" />
    <path d={paving} stroke="#f4c85a" strokeWidth=".33" fill="none" />
    <rect x={west} y={-north} width={east - west} height={north - south}
      fill="#e86846" fillOpacity=".13" stroke="#ffa88c" strokeWidth=".25" strokeDasharray="1 1" />
    {Math.abs(e) < 120 && <text x={e > 0 ? right : left} y="-18" textAnchor="middle" fill="#ffc6af" fontSize="4">18</text>}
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

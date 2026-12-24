import { useId } from "react";
import { field, trainer } from "@/lib/practice/flight/fixtures/localLesson";
import type { SurfaceState } from "@/lib/practice/flight/surface";

// North up, one drawing unit per meter. Signs use enlarged lettering.
// This view depends only on the actual pose and the field.
const { points, links, holds, turnRadiusM: r } = field;
const branches = [links.c1, links.b1].map(link => {
  const [[entry, , exit]] = link.turns;
  const end = link === links.b1 ? points.far : holds.c27.line;
  return `M${entry[0]} ${-entry[1]}A${r} ${r} 0 0 0 ${exit[0]} ${-exit[1]}V${-end[1]}`;
});
const taxi = `M${points.park[0]} ${-points.park[1]}H${points.corner[0]} ${branches.join(" ")}`;
const [padWest, padSouth, padEast, padNorth] = field.runupPad;
const padLabel = { x: padEast - 8, y: -points.runup[1] };

const board = { a18w: "18–36", a18e: "36–18", b27: "9–27", c27: "9–27" } as const;
const runwayHolds = ["a18w", "a18e", "b27", "c27"] as const;

export function Overhead({ aircraft }: { aircraft: SurfaceState }) {
  const grid = useId();
  const { eastM, northM, headingTrueDeg } = aircraft;
  const x = eastM - 51 + 33 * Math.sin(headingTrueDeg * Math.PI / 180);
  const y = -northM - 35;
  const width = 102, height = 56;
  // Reserve the bottom eight meters for the chart scale.
  const showPad = padLabel.x - 8 >= x && padLabel.x + 8 <= x + width
    && padLabel.y - 5 >= y && padLabel.y + 5 <= y + height - 8;
  // Clipping an enlarged board can turn a runway pair into another sign.
  function visible([e, n]: readonly number[], facingTrueDeg: number) {
    const angle = facingTrueDeg * Math.PI / 180;
    return (eastM - e) * Math.sin(angle) + (northM - n) * Math.cos(angle) > 0
      && Math.hypot(eastM - e, northM - n) <= field.signs.candidateRangeM
      && e - 9 >= x && e + 9 <= x + width && -n - 3 >= y && -n + 3 <= y + height;
  }
  const signs = runwayHolds.filter(key => visible(holds[key].sign, holds[key].facingTrueDeg));
  const directions = (["C", "B"] as const).filter(letter => {
    const { point, facingTrueDeg } = field.signs[letter];
    return visible(point, facingTrueDeg);
  });
  return (
    <figure className="min-w-0">
      <svg viewBox={[x, y, width, height].join(" ")} aria-hidden="true" className="w-full rounded-xl bg-[#132b30] font-mono">
        <defs>
          <pattern id={grid} width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M0 10V0H10" stroke="#345359" strokeWidth=".18" fill="none" />
          </pattern>
        </defs>
        <rect x={x} y={y} width={width} height={height} fill={`url(#${grid})`} />
        <g fill="none">
          <path d={taxi} stroke="#465860" strokeWidth={field.taxiwayWidthM} />
          <rect x={padWest} y={-padNorth} width={padEast - padWest} height={padNorth - padSouth} fill="#465860" />
          {showPad && <text x={padLabel.x} y={padLabel.y - 1} textAnchor="middle" fontSize="3.8" fill="#dbe7ee">
            Run-up<tspan x={padLabel.x} dy="4.5">pad</tspan>
          </text>}
          <path d="M-638 246H-600L-588 258V276H-638Z" fill="#465860" />
          <path d="M0 -600V600" stroke="#142129" strokeWidth={field.strips.p18.widthM} />
          <path d="M-900 0H900" stroke="#142129" strokeWidth={field.strips.p27.widthM} />
          <path d="M0 -600V600 M-900 0H900" stroke="#dce6e9" strokeWidth=".4" strokeDasharray="16 12" />
          <path d={taxi} stroke="#f3c551" strokeWidth=".4" />
        </g>
        {Object.values(field.strips).map(({ protected: [w, s, e, n] }) => (
          <rect key={w} x={w} y={-n} width={e - w} height={n - s}
            fill="#d56a51" fillOpacity=".1" stroke="#df947f" strokeWidth=".25" strokeDasharray="1 1" />
        ))}
        {runwayHolds.map(key => {
          const { line, sign, facingTrueDeg } = holds[key];
          return (
            <g key={key}>
              <g transform={`translate(${line[0]} ${-line[1]}) rotate(${facingTrueDeg - 270})`} stroke="#ffdc75" strokeWidth=".35">
                <path d="M-.8 -8V8 M-.3 -8V8" />
                <path d="M.3 -8V8 M.8 -8V8" strokeDasharray="1 .5" />
              </g>
              {signs.includes(key) && <g transform={`translate(${sign[0]} ${-sign[1]})`}>
                <rect x="-8" y="-3" width="16" height="6" rx=".5" fill="#a73c35" />
                <text y="1.4" fill="white" fontSize="4" fontWeight="bold" textAnchor="middle">
                  {board[key]}
                </text>
              </g>}
            </g>
          );
        })}
        {directions.map(letter => {
          const [e, n] = field.signs[letter].point;
          return (
            <g key={letter} transform={`translate(${e} ${-n})`} fontSize="4" fontWeight="bold" fill="#ffdc75">
              <rect x="-9" y="-3" width="18" height="6" rx=".5" />
              <rect x="2" y="-2.6" width="6.6" height="5.2" fill="#141b20" />
              <text x="4" y="1.4">A</text>
              <text x="-8" y="1.4" fill="#141b20">← {letter}</text>
            </g>
          );
        })}
        <g transform={`translate(${eastM} ${-northM}) rotate(${headingTrueDeg})`}>
          <rect x={-trainer.halfSpanM} y={-trainer.noseM} width={trainer.halfSpanM * 2}
            height={trainer.noseM + trainer.tailM} stroke="#9be4f1" strokeWidth=".26" strokeDasharray="1 .5" fill="none" />
          <path fill="#acf2ff" stroke="#0c1922" strokeWidth=".28"
            d="M-.6 -1.3Q0 -2.35 .6 -1.3L.7 -.45L5.4 -.3V.9L.7 1.16L.2 4.8L1.7 5.26V5.88L.15 5.74L0 6.2
               L-.15 5.74L-1.7 5.88V5.26L-.2 4.8L-.7 1.16L-5.4 .9V-.3L-.7 -.45Z" />
        </g>
        <g fill="#dbe7ee" fontSize="3.5" transform={`translate(${x} ${y})`}>
          <path d="M5 3L7 9L5 8L3 9Z" />
          <text x="5" y="13" textAnchor="middle">N</text>
          <rect x="74" y="48" width="25" height="7" rx="1" fill="#102128" />
          <path d="M76 51v1h10v-1" fill="none" stroke="#dbe7ee" strokeWidth=".35" />
          <text x="88" y="53">10 m</text>
        </g>
      </svg>
      <figcaption className="mt-1 text-xs text-text-dim">
        Ground reference · Traffic not shown
        <span className="sr-only">
          North-up view of aircraft footprint and taxiways.
          {showPad && " Bravo run-up pad."}
          {signs.map(key => <span key={key}> Runway sign {board[key]}.</span>)}
          {directions.map(letter => <span key={letter}> Sign on Alpha, left arrow {letter === "C" ? "Charlie" : "Bravo"}.</span>)}
        </span>
      </figcaption>
    </figure>
  );
}

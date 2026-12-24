import { useId, type MouseEvent } from "react";
import { field, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { chart, diversion, landmarkRadiusM, nm, type Comparison } from "@/lib/practice/flight/pilotage";
import { help } from "../../avionics/styles";

const scale = 60;
const x = (eastM: number) => 40 + (eastM / nm + chart.westNm) * scale;
const y = (northM: number) => 65 - northM / nm * scale;
const xy = ([e, n]: Point) => x(e) + "," + y(n);
const { bridge, dam, quarry } = field.landmarks;
const [w, s, e, n] = field.shelf.bounds;
const center = (point: Point) => "translate(" + xy(point) + ")";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const ink = "#223534", paper = "#e6e4c8", violet = "#754777";

function Geography() {
  const plots = useId(), shade = useId();
  const [bx] = bridge, [dx, dy] = dam;
  // Schematic ink for the bends and structures in outside/terrain.ts.
  const river = [[bx - 2400, 18000], [bx + 1400, 3200], [bx - 210, 600], bridge, [bx + 190, -680],
    [bx - 1500, -3600], [bx - 220, -5200], [bx - 1400, -8100], [dx + 850, dy + 240], dam] as const;
  return <>
    <defs>
      <pattern id={plots} width="164" height="118" patternUnits="userSpaceOnUse" patternTransform="rotate(7)">
        <path fill="#b3c69e" d="M0 0H51V49H0ZM96 32H164V72H96ZM24 72H71V118H24Z" />
        <path fill="#d6cd9c" d="M56 5H122V25H56ZM95 79H140V118H95Z" />
        <path d="M0 0H164V72H0ZM54 0V72M0 31H164M96 31V118" fill="none" stroke="#b4ad8c" />
      </pattern>
      <pattern id={shade} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path d="M0 0V14" stroke={violet} strokeWidth="4" opacity=".4" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={paper} />
    <rect width="100%" height="100%" fill={"url(#" + plots + ")"} opacity=".42" />
    <path fill="#98b28a" opacity=".75" d="M0 0H315Q260 85 187 94T96 187Q44 267 130 361L93 441 120 515 80 565H0ZM860 565H505Q499 509 582 478T683 419Q792 398 860 309Z" />
    <g transform={center(field.ridge.center)} fill="none" stroke="#8e8057" opacity=".7">
      {[1, 0.8, 0.6, 0.4, 0.2].map(f => <circle key={f} r={f * field.ridge.radiusM * scale / nm} />)}
    </g>
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {["#94ac88", "#416f7a", "#82c6cf"].map((color, i) =>
        <polyline key={color} points={river.map(xy).join(" ")} stroke={color} strokeWidth={[17, 9, 6][i]} />)}
      <path stroke="#426e7b" strokeWidth="2" fill="#82c6cf"
        d="M331 413L315 421L299 434L254 428L241 439L169 549L194 566L268 461L276 462L291 515L304 510L296 452L314 454L348 438Z" />
      <path stroke={ink} strokeWidth="5" d="M329 412l22 26" />
      <path stroke="#fff9dd" strokeWidth="2" d="M329 412l22 26" />
      <path stroke="#8e8266" strokeWidth="4" d="M0 107L506 65H530L870 9" />
      <path stroke="#fff3d8" strokeWidth="2" d="M0 107L506 65H530L870 9" />
    </g>
    <g fill="none" stroke="#436367" strokeWidth="1.2">
      {range(chart.westNm + 1).map(i => <path key={i} d={"M" + x(-i * nm) + " 0v565"} opacity=".38" />)}
      {range(chart.southNm + 1).map(i => <path key={i} d={"M0 " + y(-i * nm) + "h860"} opacity=".38" />)}
      <path d="M40 65H820V545H40Z" strokeWidth="2" />
    </g>
    <rect x={x(w)} y={y(n)} width={x(e) - x(w)} height={y(s) - y(n)} stroke={violet} strokeWidth="3"
      strokeDasharray="12 5" fill={"url(#" + shade + ")"} />
    <g transform={center(bridge)} stroke={ink} strokeWidth="2">
      <rect x="-15" y="-5" width="30" height="10" fill="#af493e" />
      <path d="M-9 -10V10M9 -10V10" strokeWidth="4" />
    </g>
    <g transform={center(quarry)} stroke="#706043" strokeWidth="2">
      {[1, .7, .38].map(size => <path key={size} transform={"scale(" + size + ")"} fill={size === .38 ? "#588c9d" : "#eac994"}
        d="M17 -10L-10 -17L-17 2L-12 13L0 17L15 10Z" />)}
    </g>
    <g transform={center(diversion)}>
      <circle r="19" fill={violet} stroke={paper} strokeWidth="2" />
      <text fill="white" fontWeight="bold" textAnchor="middle" fontSize="25" y="9">D</text>
    </g>
  </>;
}

function Lettering() {
  return <g className="font-mono text-[31px] @min-[23rem]:text-[23px] @min-[32rem]:text-[18px]"
    textAnchor="middle" fill={ink} stroke={paper} strokeWidth="5" paintOrder="stroke" fontWeight="600">
    {[12, 10, 8, 6, 4, 2, 0].map(i => <text key={i} x={x(-i * nm)} y={36}>{i}W</text>)}
    {[0, 2, 4, 6, 8].map(i => <text key={i} x="20" y={y(-i * nm) + 7}>{i}</text>)}
    <g className="font-sans text-[34px] @min-[23rem]:text-[26px] @min-[32rem]:text-[21px]">
      <text transform={center(bridge)} x="23" y="13" textAnchor="start">Bridge</text>
      <text transform={center(quarry)} x="21" y="-22" textAnchor="start">Quarry</text>
      <text transform={center(dam)} x="24" y="28" textAnchor="start">Dam</text>
      <text x={(x(w) + x(e)) / 2} y={y(n) - 12} fill="#663869">Shelf</text>
    </g>
    <path d="M779 170l15 -54 15 54 -15 -10Z" strokeWidth="3" />
    <text x="794" y="104">N</text>
    <text x="737" y="506">2 NM</text>
    <path d="M677 510v12h120v-12m-60 12v-8" fill="none" stroke={ink} strokeWidth="4" />
  </g>;
}

function Recorded({ review }: { review: Comparison }) {
  const { abeam, nearest, headingTrue } = review.flight;
  return <g data-layer="recording">
    <g strokeLinecap="round" strokeWidth="3.5" fill="none">
      <path stroke={ink} strokeDasharray="3 8" d={"M" + xy(dam) + "L" + xy(quarry)} />
      <path stroke="#41646a" strokeDasharray="9 8" d={"M" + xy(bridge) + "L" + xy(abeam)} />
      <circle transform={center(quarry)} r={scale * landmarkRadiusM / nm} stroke={ink} />
      {review.mine.choice === "divert" && <path stroke={violet} strokeDasharray="11 8" d={"M" + xy(abeam) + "L" + xy(diversion)} />}
      <path stroke="#025e74" strokeWidth="6" d={"M" + xy(dam) + "L" + xy(nearest)} />
    </g>
    <g transform={center(abeam) + "rotate(" + headingTrue + ")"}>
      <path d="M-2 -15Q0 -22 2 -15L3 -5L17 1V5L3 3L2 13L7 16V18L0 16L-7 18V16L-2 13L-3 3L-17 5V1L-3 -5Z"
        fill="#003e52" stroke="white" strokeWidth="2" />
    </g>
  </g>;
}

function Legend({ review }: { review: Comparison }) {
  const marks = [["Recorded", "#6fc2d8", ""], ["Planned", "#c1c8c9", "2 4"], ["Abeam", "#84a9b0", "6 4"]];
  if (review.mine.choice === "divert") marks.push(["Diversion", "#d6a1d6", "9 3"]);
  return <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
    {marks.map(([name, color, dash]) => <span key={name} className="inline-flex items-center gap-2 text-sm text-text">
      <svg width="30" height="8" aria-hidden="true">
        <path d="M0 4h30" stroke={color} strokeWidth={dash ? 2.5 : 4} strokeDasharray={dash || undefined} />
      </svg>{name}
    </span>)}
  </div>;
}

type Props = { estimate: Point | null; review: Comparison | null; mark?: (point: Point) => void };

export function Chart({ estimate, review, mark }: Props) {
  function place(event: MouseEvent<SVGSVGElement>) {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform || !mark) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    mark([(p.x - x(0)) / scale * nm, (y(0) - p.y) / scale * nm]);
  }
  return <figure className="@container min-w-0 space-y-2">
    <svg viewBox="0 0 860 565" aria-hidden="true" onClick={mark && place}
      className={"block w-full select-none rounded-lg " + (mark ? "cursor-crosshair" : "")}>
      <Geography />
      <Lettering />
      {estimate && <g transform={center(estimate)} fill="none">
        <circle r="22" stroke="white" strokeWidth="9" />
        <circle r="22" stroke="#a63812" strokeWidth="5" />
        {!review && <path d="M-12 0H12M0 -12V12" stroke="#a63812" strokeWidth="5" />}
      </g>}
      {review && <Recorded review={review} />}
    </svg>
    <figcaption className={help + " space-y-1"}>
      {review && <Legend review={review} />}
      <p>{mark ? "Mark your position when the bridge was abeam. Tap the chart or enter distances west and south." :
        review ? "The ring is your estimate. The aircraft marks the call. The recording ends at the closest approach to the quarry." :
          "North up · Each square is 1 nautical mile (NM). Numbers increase west and south."}</p>
    </figcaption>
  </figure>;
}

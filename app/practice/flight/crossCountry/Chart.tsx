import { memo } from "react";
import { mhz } from "@/lib/practice/avionics";
import { field, services, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { origin, services as copper } from "@/lib/practice/flight/crossCountry/copper/field";
import { working } from "@/lib/practice/flight/crossCountry/center";
import {
  forecast, nm, routes, sites, type Destination, type Fix, type Observation,
} from "@/lib/practice/flight/crossCountry/navigation";

export const airports = { alder: "Alder Bend", copper: "Copper Lake" } as const;
export const arrivalArea = {
  alder: "Begin near Viaduct. Call Tower over Quarry.",
  copper: "Begin near South Fork, 5.5–8.5 NM north of Mill and within 2 NM east or west of it. Call Tower over Mill.",
} as const;
const positions: Record<Destination, Point> = { alder: [0, 0], copper: origin };
const x = (east: number) => 259 + 16 * east / nm;
const y = (north: number) => 32 - 16 * north / nm;
const at = ([e, n]: Point) => x(e) + "," + y(n);
const coords = ([e, n]: Point) => [e / nm, n / nm].map(v => +v.toFixed(2)).join(", ");
export const degrees = (n: number) => String(Math.round(n) % 360).padStart(3, "0") + "°M";
export const elapsed = (minutes: number) => {
  const seconds = Math.round(minutes * 60);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
};
const { dam, viaduct, quarry, southFork, mill } = sites;
const { ridge, shelf, landmarks: { bridge } } = field;
const southbound = forecast(bridge, "southFork");
const [west, south, east, north] = shelf.bounds;
const point = (fix: Fix) => sites[fix].point;
const area = (Object.keys(airports) as Destination[]);

// The only moving trace is an optional history supplied in stopped review.
// Geography, headings and scale all use the same Alder Bend datum.
export const Plate = memo(function Plate({ history, returnLeg }: { history?: readonly Observation[]; returnLeg?: boolean }) {
  return <figure className="mx-auto max-w-[24rem]">
    <svg viewBox="0 0 352 406" aria-hidden="true" className="mx-auto w-full max-w-[24rem] rounded-lg border border-[#294751] bg-[#0c2029]">
      <g stroke="#203a46" strokeWidth=".7">
        {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${3 + 32 * i} 0v406`} />)}
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 ${32 * (i + 1)}h352`} />)}
      </g>
      <path d="M146 204l-3 24-14 15 2 13-16 12-27 4m43-16 22 8 23 26 22 3" stroke="#416879" strokeWidth="3" fill="none" />
      <ellipse cx="198" cy="293" rx="15" ry="6" fill="#416879" />
      <g stroke="#738e86" fill="#29433e">
        <circle cx={x(ridge.center[0])} cy={y(ridge.center[1])} r={16 * ridge.radiusM / nm} />
        <path d="M42 116l9-14 10 14z" />
      </g>
      <rect x={x(west)} y={y(north)} width={x(east) - x(west)} height={y(south) - y(north)}
        fill="#5b4566" fillOpacity=".45" stroke="#c997d3" strokeDasharray="4 2" />
      <g fill="#c1d6dc" fontSize="12">
        <text x="17" y="145">1,000</text>
        <text x="19" y="57" fill="#ebc5f6">Shelf</text>
        <text x="15" y="74" fontSize="11">3,500</text>
        <path d="M320 47V24l-4 8m4-8 4 8" stroke="currentColor" fill="none" />
        <text x="315" y="17">N</text>
        <path d="M239 377v5h80v-5m-40 0v5" stroke="currentColor" fill="none" />
        <text x="279" y="370" textAnchor="middle">5 NM</text>
      </g>
      {area.map(d => <g key={d}>
        <polyline points={[returnLeg && d === "copper" ? bridge : dam.point, ...routes[d].map(point)].map(at).join(" ")}
          stroke={d === "alder" ? "#83e1e4" : "#efb767"} strokeWidth="2.2"
          strokeDasharray={d === "copper" ? "6 4" : undefined} fill="none" />
        <g transform={"translate(" + at(positions[d]) + ")"} stroke="#adcbd5" strokeWidth="2">
          <circle r="9" strokeWidth="1" fill="#142d39" />
          <path d={d === "alder" ? "M-8 0H8M0-7V7" : "M-8 0H8"} />
        </g>
      </g>)}
      {returnLeg && <g>
        <circle cx={x(bridge[0])} cy={y(bridge[1])} r="4" fill="#0c2029" stroke="#f3c580" strokeWidth="1.6" />
        <text x="157" y="24" fontSize="14" fill="#f3c580" textAnchor="end">Bridge</text>
      </g>}
      {history && <polyline stroke="#fff" strokeWidth="1.6" fill="none" strokeLinejoin="round"
        points={history.map(s => at(s.point)).join(" ")} />}
      {[dam, viaduct, quarry, southFork, mill].map(s => <circle key={s.name} cx={x(s.point[0])} cy={y(s.point[1])}
        r="4" fill="#0c2029" stroke="#e0f2f4" strokeWidth="1.6" />)}
      <g fontSize="14" fontWeight="500" fill="#e0f2f4">
        <text x="244" y="17" textAnchor="end">Alder Bend</text>
        <text x="223" y="100">Quarry</text>
        <g textAnchor={returnLeg ? "end" : "start"}>
          <text x={returnLeg ? 126 : 141} y={returnLeg ? 56 : 71}>Viaduct</text>
          <text x={returnLeg ? 124 : 143} y={returnLeg ? 148 : 133}>{returnLeg ? "Dam" : "Dam · start"}</text>
        </g>
        <text x="118" y="245" textAnchor="end">South Fork</text>
        <text x="219" y="285">Copper Lake</text><text x="159" y="373">Mill</text>
      </g>
      <g className="font-mono" fontSize="12">
        <text transform={returnLeg ? "translate(145 104) rotate(-90)" : "translate(144 111)"}
          textAnchor={returnLeg ? "middle" : "start"} fill="#a8f4fb">357°M</text>
        <text x="166" y="182" fill="#f3c580">{returnLeg && southbound ? degrees(southbound.magnetic) : "177°M"}</text>
        <text x="166" y="198" fill="#c1d6dc">{returnLeg ? "from Bridge" : "from Dam"}</text>
      </g>
    </svg>
    <figcaption className="mt-2 text-xs leading-5 text-text-dim">
      True north up · 3°E · 2 NM grid · Fictional
      <br />Solid to Quarry · Dashed {returnLeg && "from Bridge "}to Mill{history ? " · White observed track, sampled" : " · No aircraft marker"}
    </figcaption>
  </figure>;
});

export function Frequencies() {
  return <section aria-label="Frequencies" className="space-y-2">
    <h3 className="font-medium">Lake Center · {mhz(working)}</h3>
    {area.map(d => <div key={d}>
      <h4 className="mb-1 text-sm text-text-dim">{airports[d]} · {coords(positions[d])} NM</h4>
      <dl className="flex flex-wrap gap-x-2 gap-y-1">
        {(["atis", "tower", "ground"] as const).map(name => <div className="flex-1" key={name}>
          <dt className="text-xs text-text-dim uppercase">{name}</dt>
          <dd className="font-mono text-sm text-[#acf2ff]">{mhz((d === "alder" ? services : copper)[name].channelKHz)}</dd>
        </div>)}
      </dl>
    </div>)}
    <p className="text-xs text-text-dim">MHz · Coverage varies. Both fields are at 100 ft MSL. Left pattern for 27 at 1,100 ft MSL in this exercise.</p>
  </section>;
}

function Legs({ destination, returnLeg }: { destination: Destination; returnLeg?: boolean }) {
  const route = routes[destination];
  const first = returnLeg ? bridge : dam.point;
  return <section className="border-t border-border pt-2">
    <h3 className={destination === "alder" ? "text-[#acf2ff]" : "text-[#f3c580]"}>{airports[destination]} · from {returnLeg ? "Bridge" : "Dam"}</h3>
    {route.map((id, i) => {
      const leg = forecast(i === 0 ? first : point(route[i - 1]), id);
      return <div key={id} className="mt-2">
        <p>{i + 1} · {sites[id].name} <span className="text-text-dim">({coords(point(id))})</span></p>
        {leg && <p className="font-mono text-xs leading-5 text-[#c9dbe3]">
          {degrees(leg.magnetic)} · {leg.distanceNm.toFixed(2)} NM · {elapsed(leg.minutes)} · {leg.fuelL.toFixed(2)} L
        </p>}
      </div>;
    })}
  </section>;
}

export const Chart = memo(function Chart({ returnLeg = false }: { returnLeg?: boolean }) {
  return <div className="space-y-3 text-sm leading-5">
    <Plate returnLeg={returnLeg} />
    <p>Dam (−8, −6) · Level cruise 18 L/h. After Center’s handoff, tune Tower. Use Card to begin the arrival. Check for traffic before joining.</p>
    {returnLeg && <p><span className="text-[#f3c580]">Home via Bridge (−5, 0)</span> · The dashed leg is a straight line from Bridge. Recalculate for your turn and the distance you fly during calls.</p>}
    <p><span className="text-[#acf2ff]">Alder Bend</span> · {arrivalArea.alder}</p>
    <p><span className="text-[#f3c580]">Copper Lake</span> · {arrivalArea.copper}</p>
    <p className="text-text-dim">GPS supports the direct Dam–Quarry leg only. It bypasses Viaduct and never updates for Copper Lake. No local NAV signal.</p>
    <Frequencies />
    <details>
      <summary className="min-h-11 cursor-pointer py-3 font-medium text-[#acf2ff]">Courses, time and fuel</summary>
      <div className="space-y-3">
        <p>Coordinates are east, north of Alder Bend in NM. Use minus for west or south. Times are minutes and seconds.</p>
        <Legs destination="alder" /><Legs destination="copper" returnLeg={returnLeg} />
        <p className="text-text-dim">Still air at 45 m/s (87 kt), 18 L/h in level cruise. No turns, descent, pattern, taxi or reserve included. Recalculate from your estimated position.</p>
      </div>
    </details>
    <details>
      <summary className="min-h-11 cursor-pointer py-3 font-medium text-[#acf2ff]">Terrain, shelf and visual cues</summary>
      <div className="space-y-2 text-text-dim">
        <p>Most ground is 100 ft MSL. The ridge peaks at 1,000 ft MSL within 1 NM of (−13, −5). The restricted shelf spans 10–12 NM west and 2–6 NM south at 3,500–4,500 ft MSL. Keep clear. The chart has no alerting.</p>
        <p>From the dam at the lake outlet, look for an elevated road across a green valley. The open quarry is 3 NM west and 4 south of Alder Bend.</p>
        <p>South Fork is a meeting of river channels. Look for two stacks and a red mill roof 3 NM west and 4 south of Copper Lake. There is a small lake just north of the runway.</p>
      </div>
    </details>
  </div>;
});

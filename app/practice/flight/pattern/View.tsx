import { useEffect, useRef, useState } from "react";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import type { Drill } from "@/lib/practice/flight/pattern/drill";
import { forward, scan, type Look } from "@/lib/practice/flight/projection";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { mountSeat, type SeatReading } from "../outside/renderer";
import { bearing, caption, key, type Reading } from "./common";

const looks = {
  Forward: { ...forward, downDeg: 9 },
  Left: { ...forward, yawDeg: -70, downDeg: 10 },
  Panel: scan,
};
type Gaze = keyof typeof looks | "Track";

function Seat({ seat, look }: { seat: SeatSnapshot; look: Look }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountSeat<DeckFrame>> | null>(null);
  const [reading, read] = useState<SeatReading | null>(null);
  useEffect(() => {
    const renderer = mountSeat<DeckFrame>(ref.current!, read, installCabin);
    scene.current = renderer;
    return () => { scene.current = null; renderer.dispose(); };
  }, []);
  useEffect(() => { scene.current?.show({ ...seat, look }); }, [look, seat]);
  return (
    <>
      <canvas className="block h-full w-full" ref={ref} role="img" aria-label={reading?.text ?? "Trainer A windscreen"} />
      {reading?.visible === false && <p role="alert" className="absolute inset-0 overflow-auto bg-surface p-3 text-sm">
        3D unavailable. Use Track and the instrument readings. {reading.text}
      </p>}
    </>
  );
}

// North up. No ideal line, no steering, and no future observations.
export function Track({ path, heading }: { path: Drill["path"]; heading: number }) {
  const { p27, p18 } = field.strips;
  const [west, east] = p27.ends;
  const [north, south] = p18.ends;
  const [x, y] = path.at(-1)!;
  const xs = path.map(p => p[0]), ys = path.map(p => p[1]);
  const left = Math.min(...xs, west.threshold[0]) - 300;
  const right = Math.max(...xs, east.threshold[0]) + 400;
  const top = Math.max(...ys, north.threshold[1]) + 300;
  const bottom = Math.min(...ys, south.threshold[1]) - 300;
  const width = right - left, size = (top - bottom) * 0.08;
  return (
    <figure className="relative h-full w-full bg-[#0b151e]">
      <svg className="block h-full w-full" role="img" aria-label="North up. Your measured ground track at Alder Bend."
        viewBox={[left, -top, width, top - bottom].join(" ")}>
        <path d={"M" + west.threshold[0] + " 0H" + east.threshold[0]} stroke="#939cac" strokeWidth={p27.widthM} />
        <path d={"M0 " + (-north.threshold[1]) + "V" + (-south.threshold[1])} stroke="#939cac" strokeWidth={p18.widthM} />
        <path d={"M" + east.threshold[0] + " 0H" + right} stroke="#647084" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
        <g fill="#d6dce5" fontSize={size} fontFamily="monospace">
          <text x={west.threshold[0]} y={-size * 0.4}>09</text>
          <text x={east.threshold[0]} y={-size * 0.4} textAnchor="end">27</text>
        </g>
        <polyline points={path.map(([e, n]) => e + "," + (-n)).join(" ")}
          stroke="#74ddd9" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
        <g transform={`translate(${x} ${-y}) rotate(${heading}) scale(${size / 15})`}>
          <path d="M0 -10L7 8L0 5L-7 8Z" fill="#ffc156" stroke="#111b26" />
        </g>
      </svg>
      <figcaption className="absolute top-1 left-1 rounded bg-bg/90 px-1 text-xs text-text-dim">↑ N · Ground track</figcaption>
    </figure>
  );
}

export function Outside({ path, reading }: { path: Drill["path"]; reading: Reading }) {
  const [look, choose] = useState<Gaze>("Forward");
  const { seat } = reading;
  return (
    <div className="min-w-0">
      <div role="group" aria-label="View" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.3rem),1fr))] gap-1 p-1">
        {(["Forward", "Left", "Panel", "Track"] as const).map(option =>
          <button key={option} onClick={() => choose(option)} aria-pressed={option === look} className={key + " px-1!"}>{option}</button>)}
      </div>
      <div className="relative h-[clamp(136px,49vw,40dvh)] overflow-hidden bg-[#06090d] lg:h-[clamp(360px,calc(100dvh-20rem),48vw)]">
        {look === "Track" || !seat ? <Track path={path} heading={seat?.pose.headingTrueDeg ?? reading.picture.trackTrue} />
          : <Seat seat={seat} look={looks[look]} />}
      </div>
    </div>
  );
}

export function Scan({ v }: { v: Reading }) {
  const p = v.p;
  if (!p) return <p role="alert" className="p-2 text-sm text-accent-bright">Instrument readings unavailable.</p>;
  const gauges = [
    ["IAS kt", p.airspeedKt?.toFixed(1)],
    ["ft MSL", Math.round(p.altitudeFtMsl).toLocaleString("en-US")],
    ["ft/min", Math.round(p.verticalFpm)],
    ["HDG M", p.headingMagDeg === null ? null : bearing(p.headingMagDeg)],
  ] as const;
  return (
    <section aria-label="Indicated readings" className="border-y border-border bg-surface px-1 py-2">
      {v.contact && <p className="mb-2 text-center text-xs text-text-dim">Last instrument readings before contact</p>}
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.55rem),1fr))] divide-x divide-border">
        {gauges.map(([name, value]) => (
          <div key={name} className="text-center">
            <dt className={caption}>{name}</dt>
            <dd className="font-mono text-xl font-medium text-[#b9f4f2] lg:text-3xl">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap justify-evenly gap-x-2 px-1 font-mono text-xs text-text-dim lg:mt-2 lg:text-sm">
        <span>Pitch {p.pitchDeg?.toFixed(1) ?? "—"}°</span>
        <span>{Math.round(p.rpm)} rpm</span>
        <span>Flaps {p.flapsDeg ?? "—"}°</span>
      </div>
    </section>
  );
}

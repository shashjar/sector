import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { PerspectiveCamera, Vector3 } from "three";
import { trainer } from "@/lib/practice/flight/fixtures/localLesson";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import {
  cabinPoint, forward, setCabinCamera, setCamera, viewport, type Look,
} from "@/lib/practice/flight/projection";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { mountSeat, type SeatReading } from "../outside/renderer";
import { key, type Controls } from "./common";

const center = { ...forward, downDeg: 17 };
const views = {
  Left: { ...forward, yawDeg: -75, downDeg: 6 },
  Ahead: center,
  Right: { ...forward, yawDeg: 75, downDeg: 6 },
};
type Gaze = keyof typeof views;

// The fallback is an explicitly labeled, forward-only drawing. The aircraft
// stays fixed against the eye. Project true vertical into camera space to
// place the horizon, independent of the attitude indicator's lag.
export function Horizon({ pose }: Pick<SeatSnapshot, "pose">) {
  const sky = useId(), ground = useId(), nose = useId();
  const camera = new PerspectiveCamera();
  const area = viewport(720, 405);
  const look = { ...forward, downDeg: 6 };
  setCamera(camera, pose, look, area);
  const up = new Vector3(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  const height = (x: number) => 202.5 + ((x - 360) * up.x - area.focal * up.z) / up.y;
  const left = height(0), right = height(720);
  const north = camera.position.clone().add(new Vector3(0, 0, -1000)).project(camera);
  const ref = 360 * (1 + north.x);
  setCabinCamera(camera, look, area);
  const edge = ([f, r, u]: readonly [number, number, number], side: number) => {
    const p = cabinPoint([f, r * side, u]).project(camera);
    return [360 * (1 + p.x), 202.5 * (1 - p.y)];
  };
  const [x, y] = edge(trainer.cowling, -1), [a] = edge(trainer.cowling, 1);
  const [b, c] = edge(trainer.glareShield, -1), [d] = edge(trainer.glareShield, 1);
  return (
    <svg viewBox="0 0 720 405" role="img"
      aria-label={"Forward horizon " + (Math.abs(up.x) < 0.01 ? "level" : up.x < 0 ? "rising to the right" : "rising to the left")
        + (height(360) < y ? ", above the nose" : ", behind the nose")}
      className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={sky} x2="0%" y2="100%"><stop stopColor="#74a7c6" /><stop offset="65%" stopColor="#e4edf0" /></linearGradient>
        <linearGradient id={ground} x2="0%" y2="100%"><stop stopColor="#88937c" /><stop offset="100%" stopColor="#444e45" /></linearGradient>
        <linearGradient id={nose} x2="0%" y2="100%"><stop stopColor="#e1e3de" /><stop offset="100%" stopColor="#5f6a70" /></linearGradient>
      </defs>
      <path d="M0 0H720V405H0Z" fill={"url(#" + sky + ")"} />
      <path d={`M0 ${left}L720 ${right}V600H0Z`} fill={"url(#" + ground + ")"} />
      <path d={`M0 ${left}L720 ${right}`} stroke="#445246" strokeWidth="2" />
      {north.z < 1 && ref > 12 && ref < 708 && <g transform={`translate(${ref} ${height(ref)})`} fill="#172b37">
        <path d="M-6 -11H6L0 -2Z" /><text y="-14" fontSize="19" textAnchor="middle">N</text>
      </g>}
      <path d={`M${b} ${c}L${x} ${y + 10}Q${x + 18} ${y} ${x + 48} ${y}H${a - 48}Q${a - 18} ${y} ${a} ${y + 10}L${d} ${c}Z`}
        fill={"url(#" + nose + ")"} />
      <path d={`M${b} ${c}H${d}V405H${b}Z`} fill="#17212a" stroke="#364149" strokeWidth="6" />
    </svg>
  );
}

function Cabin({ seat, look, lost }: { seat: SeatSnapshot; look: Look; lost: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof mountSeat<DeckFrame>> | null>(null);
  const [reading, setReading] = useState<SeatReading | null>(null);
  useEffect(() => {
    const scene = mountSeat<DeckFrame>(canvas.current!, next => {
      if (!next.visible) lost();
      else setReading(prev => prev?.look === next.look && prev.text === next.text ? prev : next);
    }, installCabin);
    renderer.current = scene;
    return () => { renderer.current = null; scene.dispose(); };
  }, [lost]);
  useEffect(() => {
    renderer.current?.show({ ...seat, look });
  }, [seat, look]);
  // A previous glance can finish drawing after a new direction is selected.
  const label = reading?.look === look ? reading.text : "Loading cockpit view";
  return <canvas ref={canvas} className="block h-full w-full" role="img" aria-label={label} />;
}

export function Outside({ controls }: { controls: Controls }) {
  const [sketch, chooseSketch] = useState(false), [failed, reportLoss] = useState(false);
  const [direction, look] = useState<Gaze>("Ahead");
  const input = useRef(controls.input);
  useLayoutEffect(() => { input.current = controls.input; }, [controls.input]);
  const lost = useCallback(() => {
    reportLoss(true);
    chooseSketch(true);
    input.current?.pause();
  }, []);
  const { seat } = controls.seat;
  if (!seat) return <p role="alert">The panel is unavailable. Stop to review the last supported reading.</p>;
  return (
    <section aria-label="Outside reference" className="@container/view relative min-w-0 overflow-hidden bg-[#070a0e]">
      <div className="relative h-[clamp(154px,52vw,42dvh)] lg:h-[clamp(360px,calc(100dvh-12rem),65vw)]">
        {sketch ? <Horizon pose={seat.pose} /> : <Cabin seat={seat} look={views[direction]} lost={lost} />}
      </div>
      <div className="flex flex-row-reverse flex-wrap items-start justify-between gap-1 p-2 @min-[16rem]/view:absolute @min-[16rem]/view:inset-x-0 @min-[16rem]/view:top-0">
        <button className={key + " bg-bg/90!"} onClick={() => {
          reportLoss(false);
          chooseSketch(!sketch);
          look("Ahead");
        }}>{sketch ? "3D cockpit" : "Sketch"}</button>
        {!sketch && <div role="group" aria-label="Look outside" className="flex flex-wrap rounded-lg bg-bg/90">
          {(Object.keys(views) as Gaze[]).map(name => (
            <button key={name} type="button" className={key + " border-transparent! bg-transparent!"}
              aria-pressed={direction === name} onClick={() => look(name)}>{name}</button>
          ))}
        </div>}
        {sketch && <p className="rounded-md bg-bg/90 px-2 py-1 text-xs">Horizon sketch</p>}
      </div>
      {failed && <p role="alert" className="p-2 text-sm text-accent-bright">3D view lost. Forward sketch only. Check the indications before continuing.</p>}
    </section>
  );
}

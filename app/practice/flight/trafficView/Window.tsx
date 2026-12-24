import { useId, useState, type RefObject } from "react";
import { forward, type Look } from "@/lib/practice/flight/projection";
import { direction, EyePosition, useGaze } from "../outside/controls";
import { help, key } from "../../avionics/styles";
import type { TrafficFrame, TrafficReading } from "./layer";

export type Lens = { look: Look; magnification: number };
export const seated: Lens = { look: { ...forward, downDeg: 15 }, magnification: 1 };
const glances = [
  ["Left", -40, 6], ["Ahead", 0, 6], ["Right", 40, 6], ["Low", 0, 12], ["Panel", 0, 46],
] as const;

export function Window({ canvas, frame, read, lens, change, sameScene }: {
  canvas: RefObject<HTMLCanvasElement | null>; frame: TrafficFrame; read: TrafficReading | null;
  lens: Lens; change: (lens: Lens) => void; sameScene: boolean;
}) {
  const [adjust, setAdjust] = useState(false);
  const [text, setText] = useState(false);
  const instructions = useId(), cue = useId();
  const { look, magnification } = lens;
  const setLook = (look: Look) => change({ look, magnification });
  const recenter = () => change({ ...seated, look: { ...seated.look, eyeM: look.eyeM } });
  const bindings = useGaze({ look, setLook, recenter }, undefined, magnification > 1 ? 260 * magnification : undefined);
  const numbers = frame.indications;
  const hidden = text || !(read?.visible ?? sameScene);
  const observation = !read ? "Updating view…" : read.cues === null ? "View measurement unavailable." :
    read.cues.length ? read.cues.join(" ") : "No distinct shape in this view.";
  return <section aria-label="Seated view" className="min-w-0 overflow-hidden rounded-xl border border-border-strong bg-surface">
    <div className="relative aspect-[5/4] bg-bg focus-within:outline-2 focus-within:-outline-offset-3 focus-within:outline-accent-bright sm:aspect-[3/2]">
      <canvas {...bindings} ref={canvas} tabIndex={0} aria-label="Look around the cockpit"
        aria-describedby={instructions + " " + cue}
        className={"absolute inset-0 h-full w-full cursor-grab touch-none outline-offset-[-3px]! active:cursor-grabbing " +
          (hidden ? "opacity-0" : "")} />
      {hidden && <div className="pointer-events-none absolute inset-0 grid place-content-center p-3 text-sm">
        <p className="font-medium">{read?.visible === false ? "3D unavailable" : text ? "Text view" : "Preparing view…"}</p>
      </div>}
    </div>
    <div id={cue} className="space-y-1 border-t border-border px-3 py-2">
      <p className="font-mono text-xs text-[#a8c4ce]">{direction(look).replace(/\.$/, "")} · {magnification}×</p>
      <p className="text-sm text-text" aria-live="polite">{observation}</p>
      {hidden && read && <p className="text-sm">{read.text}</p>}
    </div>
    <div className="space-y-1 border-t border-border p-2">
      <div role="group" aria-label="Look direction" className="flex flex-wrap gap-1">
        {glances.map(([name, yawDeg, downDeg]) => <button key={name} type="button" className={key + " grow"}
          aria-pressed={look.yawDeg === yawDeg && look.downDeg === downDeg}
          onClick={() => setLook({ ...look, yawDeg, downDeg })}>{name}</button>)}
      </div>
      <div className="flex flex-wrap gap-1">
        <div role="group" aria-label="Magnification" className="flex grow flex-wrap gap-1">
          {[1, 4, 16, 32].map(value => <button key={value} type="button" className={key + " min-w-11 grow"}
            aria-pressed={magnification === value} onClick={() => change({ look, magnification: value })}>
            {value}×
          </button>)}
        </div>
        <button type="button" className={key + " grow"} onClick={recenter}>Reset view</button>
        <button type="button" className={key + " grow"} aria-expanded={adjust} onClick={() => setAdjust(!adjust)}>Seat</button>
        {read?.visible !== false && <button type="button" className={key + " grow"} aria-pressed={text}
          onClick={() => setText(!text)}>Text view</button>}
      </div>
    </div>
    {adjust && <EyePosition look={look} setLook={setLook} />}
    <div id={instructions} className={help + " space-y-1 px-3 pb-3"}>
      <p>Drag or use arrow keys to look. Home resets the view. Magnification is a study aid.</p>
      <p>{Math.round(numbers.compassMagDeg)}° magnetic · {Math.round(numbers.altitudeFtMsl).toLocaleString("en-US")} ft MSL</p>
    </div>
  </section>;
}

import { useEffect, useRef, useState } from "react";
import type { Recording } from "@/lib/practice/flight/pilotage";
import { bridgeLook, magnification } from "@/lib/practice/flight/pilotage/view";
import { key } from "../../avionics/styles";
import { mountSeat } from "../outside/renderer";

type View = Recording["sights"][number];

function Window({ view }: { view: View }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountSeat> | null>(null);
  const [visible, setVisible] = useState<boolean | null>(null);
  useEffect(() => {
    const mounted = mountSeat(canvas.current!, reading => setVisible(reading.visible));
    scene.current = mounted;
    return () => { mounted.dispose(); scene.current = null; };
  }, []);
  useEffect(() => {
    scene.current?.show({
      pose: view.pose, weather: view.weather, magnification, look: bridgeLook(view.pose),
    });
  }, [view]);

  return <div className="relative grid overflow-hidden rounded-lg border border-border bg-bg">
    <canvas ref={canvas} aria-hidden="true" className="col-start-1 row-start-1 block aspect-video w-full min-w-0 self-center" />
    {visible === false ? <p className="relative col-start-1 row-start-1 self-center p-4 text-sm">
      3D unavailable. Use the pilot’s notes below.
    </p> : visible && <p className="absolute right-2 bottom-2 rounded bg-[#101a20df] px-2 py-1 font-mono text-xs text-white">
      Left · {magnification}×
    </p>}
  </div>;
}

const views = ["At dam", "2 min", "Abeam"] as const;
const notes = [
  "Over the dam. The bridge is ahead and to the left.",
  "The bridge is farther around to the left, still ahead of the wing.",
  "The center of the bridge is directly off the left wing. The pilot stops the clock.",
];

export function Sighting({ flight, timed }: { flight: Recording; timed: boolean }) {
  const [index, choose] = useState(timed ? 2 : 0);
  return <figure className="space-y-2">
    <Window view={flight.sights[index]} />
    <div role="group" aria-label="Recorded views" className="flex flex-wrap gap-1">
      {views.slice(0, timed ? 3 : 2).map((text, i) => <button key={i} type="button" className={key + " grow"}
        aria-pressed={i === index} onClick={() => choose(i)}>{text}</button>)}
    </div>
    <figcaption aria-live="polite" className="text-sm leading-snug text-text">{notes[index]}</figcaption>
  </figure>;
}

import { AdditionalRegion } from "../outside/Region";
import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { forward } from "@/lib/practice/flight/projection";
import { key } from "../cockpit/Handling";
import { OutsideFocus, type FocusView } from "../interior/OutsideFocus";
import styles from "../ramp/ramp.module.css";
import type { DeckProps } from "./Deck";
import { sightlines } from "./sightlines";

const glances = {
  Left: [-75, 0], Ahead: [0, 0], Right: [75, 0], Down: [0, 55],
} as const;
type Direction = keyof typeof glances;
type Picture = Pick<DeckProps, "seat" | "traffic" | "initialLook">;

export function Glance({ seat, traffic, initialLook }: Picture) {
  const region = useContext(AdditionalRegion);
  const measure = useRef<HTMLDivElement>(null);
  const reader = useRef<ReturnType<typeof sightlines> | null>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const [direction, turn] = useState<Direction>("Ahead");
  const [study, focus] = useState<FocusView | null>(null);
  const [report, show] = useState<string>();
  const [f, r, u] = initialLook?.eyeM ?? forward.eyeM;
  const lens = useMemo<FocusView>(() => {
    const [yawDeg, downDeg] = glances[direction];
    return study ?? { look: { eyeM: [f, r, u], yawDeg, downDeg }, magnification: 1 };
  }, [direction, f, r, u, study]);
  useLayoutEffect(() => () => {
    reader.current?.dispose();
    reader.current = null;
  }, [region]);
  useLayoutEffect(() => {
    const box = measure.current!;
    let closed = false;
    let width = -1, height = -1;
    // Recheck before paint, but only announce an actual change of cues.
    // A long advance can pass many ticks with the same landmarks in sight.
    function read() {
      if (closed) return;
      if (width === box.clientWidth && height === box.clientHeight) return;
      width = box.clientWidth;
      height = box.clientHeight;
      if (!width || !height) return show(undefined);
      let text: string;
      try {
        reader.current ??= sightlines(region);
        text = reader.current.read(seat, lens, width, height, traffic);
      } catch {
        reader.current?.dispose();
        reader.current = null;
        text = "Outside description unavailable. The panel and radio are still available.";
      }
      show(text);
    }
    read();
    const resize = new ResizeObserver(read);
    resize.observe(box);
    return () => { closed = true; resize.disconnect(); };
  }, [seat, traffic, lens, region]);

  function close() {
    focus(null);
    closer.current?.focus();
  }
  return <section className="space-y-2" aria-label="Outside description"
    onKeyDown={e => { if (study && e.key === "Escape" && !e.defaultPrevented) close(); }}>
    {/* Measure the full slot including the parent's padding, like the 3D
        canvas. A hidden station measures zero and discards its cues. */}
    <div aria-hidden="true" className="pointer-events-none invisible absolute inset-0 overflow-hidden">
      <div ref={measure} className={styles.fieldSize} />
    </div>
    <div role="group" aria-label="Look around" className="flex flex-wrap gap-1">
      {(Object.keys(glances) as Direction[]).map(name => (
        <button type="button" key={name} className={key + " flex-1 basis-14"}
          aria-pressed={!study && direction === name} aria-label={"Look " + name.toLowerCase()}
          onClick={() => { focus(null); turn(name); }}>{name}</button>
      ))}
      {traffic && <button type="button" ref={closer} className={key + " flex-1 basis-14 text-xs!"}
        aria-expanded={!!study} onClick={() => focus(study ? null : lens)}>Look closer</button>}
    </div>
    <p className="leading-5" role="status" aria-busy={!report}>
      {report ?? "Checking view…"}
    </p>
    {study && <OutsideFocus stepped view={study} change={focus} close={close} />}
    <p className="text-xs leading-5 text-text-dim">12 o’clock is straight ahead. A blocked view can hide traffic.</p>
  </section>;
}

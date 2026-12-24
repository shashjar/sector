"use client";

import { AdditionalRegion, type Region } from "../outside/Region";

import { useContext, useEffect, useEffectEvent, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { detailText, inspection, lowerControls, parts, returning, type Lens, type Target } from "@/lib/practice/flight/interior/inspection";
import { instrumentLayout, navigationStatus, stackLayout, type StackId } from "@/lib/practice/flight/interior/panel";
import { isStack } from "@/lib/practice/flight/stack";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { scan, viewport, type Look } from "@/lib/practice/flight/projection";
import { direction, EyePosition, useGaze } from "../outside/controls";
import { mountSeat, sameLens, type SeatReading } from "../outside/renderer";
import { installCabin, instrumentAt, type DeckFrame } from "./assembly";
import type { Targets } from "@/lib/practice/flight/trafficView";
import { mountTraffic } from "../trafficView/layer";
import { Sight } from "../trafficView/sight";
import { OutsideFocus, type FocusView } from "./OutsideFocus";
import { TextPanel } from "./TextPanel";
import { ReachDock, useSurface, type Place, type Reach } from "../reach/surface";
import { StackDock, TextStack } from "../stack/StackDock";

type Inspection = { part: Target; previous: Lens; fromCanvas: boolean; upright?: Lens };
const targets = [...parts, ...lowerControls];
const groups = [["Flight and engine", instrumentLayout], ["Radio and navigation", stackLayout],
  ["Lower controls", lowerControls]] as const;
const glances = [
  ["Left", -75, 0], ["Forward", 0, 0], ["Scan", 0, 26], ["Down", 0, 55], ["Right", 75, 0],
] as const;
const key = "min-h-11 min-w-11 rounded-md border border-transparent px-2 text-sm font-medium text-text hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-accent-bright sm:px-3";
const primary = key + " border-border-strong bg-surface-2 text-accent-bright";

// Keep the same instrument pick surface when the flight has other
// aircraft. Announce only the unlabeled shapes from this exact view.
function attach(canvas: HTMLCanvasElement, update: (value: SeatReading) => void, withTraffic: boolean, region?: Region) {
  if (!withTraffic) return mountSeat<DeckFrame>(canvas, update, installCabin, undefined, region);
  const layer = mountTraffic(canvas, (_, read) => {
    const traffic = read.cues === null ? "Traffic view unavailable."
      : read.cues.length ? read.cues.join(" ") : "No distinct aircraft shape in this view.";
    update({ ...read, text: read.text + " " + traffic });
  }, region);
  return { ...layer, show(frame: DeckFrame, targets?: Targets) {
    if (targets) layer.show({ ...frame, targets });
  } };
}

// A seat without a control adapter stays read-only. The same camera handles
// viewing, inspection and reaching, including after a seat adjustment.
export default function Cockpit({ seat, signal, reach, traffic, initialLook = scan }: {
  seat: SeatSnapshot; signal?: AbortSignal; reach?: Reach; traffic?: Targets; initialLook?: Look;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cockpit = useRef<HTMLElement>(null);
  const alternateButton = useRef<HTMLButtonElement>(null);
  const priorOwner = useRef<Element | null>(null);
  const renderer = useRef<ReturnType<typeof attach> | null>(null);
  const inspectButton = useRef<HTMLButtonElement>(null), returnButton = useRef<HTMLButtonElement>(null);
  const sliders = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState<Lens>({ look: initialLook });
  const [reading, setReading] = useState<SeatReading | null>(null);
  const [attempt, retry] = useState(0);
  const [text, setText] = useState(false);
  const [adjusting, adjust] = useState(false);
  const [choice, select] = useState<Target["id"]>("attitude");
  const [detail, inspect] = useState<Inspection | null>(null);
  const [study, focus] = useState<FocusView | null>(null);
  const animation = useRef<{ frame: number; target: Lens } | null>(null);
  const focusAfter = useRef<"view" | "return" | "inspect" | null>(null);
  const instructions = useId(), orientation = useId();
  const unavailable = reading?.visible === false;
  const alternate = text || unavailable;
  const stack = reach?.stack;
  const unit = stack && detail && isStack(detail.part.id) ? detail.part.id : undefined;

  // Capture before React replaces the focused controls. On graphics loss
  // the pilot may be using the radio or writing a note outside the cockpit.
  function rememberFocus() {
    const owner = document.activeElement;
    priorOwner.current = cockpit.current?.contains(owner) ? owner : null;
  }
  function presentText(enabled: boolean) {
    rememberFocus();
    setText(enabled);
  }
  useLayoutEffect(() => {
    const owner = priorOwner.current;
    priorOwner.current = null;
    const active = document.activeElement;
    if (!owner || document.hidden || (active !== owner && active !== document.body)) return;
    // The normal Text view toggle stays mounted. Leave it or another
    // surviving control in place, even if the canvas has been replaced.
    if (owner.isConnected && !owner.closest('[hidden],[aria-hidden="true"]')) return;
    (alternate ? alternateButton.current : canvas.current)?.focus();
  }, [alternate, unavailable, text]);

  const graphicsLost = useEffectEvent(() => {
    // Pausing can disable and blur a held switch before the text panel
    // is measured. Remember only focus inside this cockpit.
    rememberFocus();
    reach?.graphicsLost();
  });
  const withTraffic = !!traffic;
  const region = useContext(AdditionalRegion);
  const ready = useEffectEvent(() => {
    if (!animation.current && !reach?.look) reach?.settled();
  });
  useEffect(() => {
    const node = canvas.current!;
    const scene = attach(node, next => {
      setReading(last => last?.text === next.text && last.visible === next.visible && sameLens(last, next) ? last : next);
      if (node.ariaBusy === "false") ready();
    }, withTraffic, region);
    renderer.current = scene;
    scene.onFailure(() => graphicsLost());
    return () => {
      scene.dispose();
      renderer.current = null;
    };
  }, [attempt, withTraffic, region]);
  const glance = reach?.look ?? 0;
  const activeStudy = alternate ? null : study;
  const visible = useMemo<Lens & { magnification?: number }>(() => activeStudy ?? (glance
    ? { look: { ...lens.look, yawDeg: glance * 75, downDeg: 0 } } : lens), [activeStudy, glance, lens]);
  const description = reading && sameLens(visible, reading) ? reading.text : "Updating view…";
  const sight = useContext(Sight);
  useImperativeHandle(sight, () => () => {
    const scene = renderer.current;
    if (!scene || !("sight" in scene) || !traffic || alternate) return null;
    return scene.sight(traffic, visible.look, visible.focalPx, visible.magnification);
  }, [traffic, visible, alternate]);
  const paint = stack?.paint;
  const cancelGrip = stack?.cancel;
  // A zoom, head movement, retry or text view invalidates the frozen cap,
  // even if the same unit stays selected. Normal sample updates do not.
  useLayoutEffect(() => cancelGrip, [cancelGrip, visible, alternate, attempt, unit]);
  // The radio dock takes a different height from the flight controls.
  // Measure the actual canvas on entry, before the pilot can reach a cap.
  useLayoutEffect(() => {
    const node = canvas.current;
    if (!unit || !detail || !node?.clientWidth || !node.clientHeight) return;
    const size = viewport(node.clientWidth, node.clientHeight);
    setLens(current => {
      const next = inspection(detail.part, current.look.eyeM, size);
      return current.focalPx === next.focalPx ? current : next;
    });
  }, [detail, unit]);
  const pausedInspection = !signal && !!detail;
  useEffect(() => {
    renderer.current?.show({ ...seat, ...visible, stack: paint, textOnly: alternate, pausedInspection }, traffic);
  }, [seat, visible, attempt, paint, alternate, traffic, pausedInspection]);

  function stopMoving() {
    if (animation.current) cancelAnimationFrame(animation.current.frame);
    animation.current = null;
  }
  // A pilot can move their head while paused. Resuming mid-movement must
  // not strand the eye between two positions when the input signal changes.
  useEffect(() => stopMoving, []);
  useEffect(() => {
    function finish() {
      if (animation.current) setLens(animation.current.target);
      stopMoving();
    }
    signal?.addEventListener("abort", finish);
    window.addEventListener("blur", finish);
    return () => {
      signal?.removeEventListener("abort", finish);
      window.removeEventListener("blur", finish);
    };
  }, [signal]);
  useEffect(() => {
    if (focusAfter.current === "view") canvas.current?.focus();
    if (focusAfter.current === "return") {
      returnButton.current?.focus({ preventScroll: true });
      canvas.current?.scrollIntoView({ block: "nearest" });
    }
    if (focusAfter.current === "inspect") inspectButton.current?.focus();
    focusAfter.current = null;
  }, [detail]);
  useEffect(() => {
    if (adjusting) sliders.current?.scrollIntoView({ block: "nearest" });
  }, [adjusting]);

  function setLook(look: Look) {
    stopMoving();
    setLens({ look, focalPx: detail ? lens.focalPx : undefined });
  }
  function recenter() {
    stopMoving();
    inspect(null);
    reach?.close();
    setLens({ look: scan });
  }
  function read(part: Target, fromCanvas: boolean) {
    if (detail || signal?.aborted) return;
    const previous = animation.current?.target ?? lens;
    stopMoving();
    focusAfter.current = "return";
    select(part.id);
    inspect({ part, previous, fromCanvas });
    const surface = canvas.current;
    const fit = ("center" in part || (stack && isStack(part.id))) && surface?.clientWidth && surface.clientHeight
      ? viewport(surface.clientWidth, surface.clientHeight) : undefined;
    setLens(inspection(part, previous.look.eyeM, fit));
  }
  function frame(fit: boolean) {
    const surface = canvas.current;
    if (!detail || !surface || captured()) return;
    const eye = (animation.current?.target ?? lens).look.eyeM;
    stopMoving();
    const size = fit && surface.clientWidth && surface.clientHeight
      ? viewport(surface.clientWidth, surface.clientHeight) : undefined;
    setLens(inspection(detail.part, eye, size));
  }
  function moveTo(target: Lens) {
    const surface = canvas.current;
    stopMoving();
    if (target === lens || matchMedia("(prefers-reduced-motion: reduce)").matches
      || !surface?.clientWidth || !surface.clientHeight) {
      setLens(target);
      return;
    }
    const { focal } = viewport(surface.clientWidth, surface.clientHeight);
    const start = performance.now();
    function settle(now: number) {
      const t = (now - start) / 220;
      setLens(returning(lens, target, focal, t));
      animation.current = t < 1 ? { frame: requestAnimationFrame(settle), target } : null;
    }
    animation.current = { frame: requestAnimationFrame(settle), target };
  }
  function restore() {
    if (!detail || captured()) return;
    focusAfter.current = detail.fromCanvas ? "view" : "inspect";
    inspect(null);
    reach?.close();
    moveTo(detail.previous);
  }
  function lean() {
    const node = canvas.current;
    if (!detail || !("leanEyeM" in detail.part) || !node?.clientWidth || !node.clientHeight || captured()) return;
    reach?.clearNotice();
    // Keep the exact eye, pan and zoom from before leaning, independently
    // of the wider view to which Return takes the pilot.
    if (detail.upright) {
      inspect({ ...detail, upright: undefined });
      moveTo(detail.upright);
    } else {
      inspect({ ...detail, upright: animation.current?.target ?? lens });
      moveTo(inspection(detail.part, detail.part.leanEyeM, viewport(node.clientWidth, node.clientHeight)));
    }
  }

  const { look } = lens;
  function tap(x: number, y: number) {
    if (detail || animation.current) return;
    const part = instrumentAt(renderer.current?.pick(x, y) ?? null);
    if (part) read(part, true);
  }
  function outside(next: FocusView | null) {
    stopMoving();
    adjust(false);
    focus(next);
    canvas.current?.focus({ preventScroll: true });
    canvas.current?.scrollIntoView({ block: "nearest" });
  }
  const gaze = useGaze(activeStudy ? {
    look: activeStudy.look,
    setLook: look => focus({ ...activeStudy, look }),
    recenter: () => outside(null),
  } : { look, setLook, recenter, tap }, signal, visible.focalPx, visible.magnification);
  const { captured, ...surface } = useSurface(gaze, activeStudy ? undefined : reach, (x, y) => {
    if (glance || animation.current || !renderer.current) return "waiting";
    return renderer.current.surface(x, y);
  }, signal, unit);
  function inspectControls(id: Place | StackId) {
    const part = lowerControls.find(group => group.id === id) ?? stackLayout.find(item => item.id === id)!;
    const canvasNode = canvas.current;
    const size = canvasNode?.clientWidth && canvasNode.clientHeight
      ? viewport(canvasNode.clientWidth, canvasNode.clientHeight) : undefined;
    const current = detail?.upright ?? animation.current?.target ?? lens;
    stopMoving();
    focusAfter.current = "view";
    inspect({ part, previous: detail?.previous ?? current, fromCanvas: true });
    setLens(inspection(part, current.look.eyeM, size));
    canvasNode?.scrollIntoView({ block: "start" });
  }
  const canLean = detail && "leanEyeM" in detail.part;
  // Block camera moves during a grip. Text view remains an explicit way
  // to abandon a radio press, even with a key cap still under the pointer.
  const tools = detail && (
    <div role="group" aria-label="Inspection"
      className={"flex min-w-0 flex-wrap items-center justify-center [&>button]:min-h-[44px]"
        + (canLean ? " max-sm:[&>button]:px-[3px]" : "")}
      onPointerDownCapture={event => { if (!unit && captured()) event.preventDefault(); }}>
      <button type="button" ref={returnButton} className={primary} onClick={restore}>
        <span className={canLean ? "max-sm:sr-only" : undefined}>← </span>Return
      </button>
      <button type="button" className={key} onClick={() => frame(true)}>Fit</button>
      <button type="button" className={key} onClick={() => frame(false)}>Detail</button>
      {canLean && (
        <button type="button" className={key + " min-w-16 text-accent-bright sm:min-w-20"}
          onClick={lean}>{detail.upright ? "Sit back" : "Lean"}</button>
      )}
      {unit && <button type="button" className={key} onClick={() => presentText(true)}>Text view</button>}
    </div>
  );
  const reaching = !!(reach && detail && "rows" in detail.part);
  const checkingNav = detail?.part.id === "navigator" || detail?.part.id === "cdi";
  return (
    <section ref={cockpit} aria-label="Trainer A cockpit" className="bg-bg text-text"
      onKeyDown={event => {
        if (event.key === "Enter" && event.repeat && event.target instanceof HTMLButtonElement) event.preventDefault();
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (activeStudy) outside(null);
        else if (detail) restore();
      }}>
      <div hidden={alternate && !withTraffic} aria-hidden={alternate || undefined}
        className={alternate ? "invisible h-0 overflow-hidden" : "relative focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-accent"}>
        <canvas key={attempt} ref={canvas} tabIndex={alternate ? -1 : 0} aria-label="Look around the cockpit" aria-describedby={instructions + " " + orientation}
          className={"peer block w-full min-w-0 touch-none outline-none " + (unit ? "h-[clamp(136px,45dvh,75vw)]" : reach
            ? "h-[clamp(136px,calc(100dvh-16rem),145vw)] max-sm:h-[clamp(136px,calc(100dvh-18rem),145vw)]"
            : "h-[clamp(180px,calc(100dvh-7rem),68vw)] max-md:h-[clamp(180px,calc(100dvh-12rem),150vw)]")}
          {...surface} />
        <span aria-hidden="true" className={"pointer-events-none invisible absolute right-2 bottom-2 rounded bg-bg/90 px-2 py-1 text-xs text-text peer-aria-busy:visible peer-aria-busy:transition-[visibility] peer-aria-busy:duration-0 "
          + (reading ? "peer-aria-busy:delay-[250ms]" : "peer-aria-busy:delay-500")}>
          {reading ? "Updating view…" : "Loading cockpit…"}
        </span>
      </div>
      {unavailable && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-border p-2 text-sm">
          <p role="status">3D view unavailable. Your current readings are below. {reading.issue}</p>
          <button type="button" ref={alternateButton} className={primary} disabled={reach?.pauseToRetry} onClick={() => {
            setReading(null);
            presentText(false);
            retry(n => n + 1);
          }}>{reach?.pauseToRetry ? "Pause to retry 3D" : "Retry 3D"}</button>
        </div>
      )}
      {!alternate && detail && !reaching && !unit && (
        <div className="flex min-h-16 flex-wrap items-center justify-center gap-2 border-y border-border bg-surface p-2">
          {tools}
          {checkingNav && <span className="sr-only" role="status">{navigationStatus(seat.indications)}</span>}
          <p className="min-w-0 max-w-xl wrap-anywhere px-2 text-sm tabular-nums" aria-live={checkingNav ? "off" : "polite"}>
            <strong>{detail.part.label}</strong> · {detailText(detail.part, seat)}
          </p>
        </div>
      )}
      {!alternate && stack && unit && <StackDock binding={stack} unit={unit} select={inspectControls} tools={tools} />}
      {activeStudy && <OutsideFocus view={activeStudy} change={outside} close={() => outside(null)} />}
      {!alternate && !activeStudy && reach && !unit && <ReachDock reach={reach} inspect={inspectControls} tools={reaching ? tools : null} />}
      {!unavailable && !activeStudy && (!detail || alternate) && (
        <div className="flex min-h-16 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-y border-border bg-surface p-1">
          {!alternate && (
            <>
              <div role="group" aria-label="Glance" className="flex flex-wrap justify-center">
                {glances.map(([title, yawDeg, downDeg]) => (
                  <button key={title} className={key} type="button" aria-pressed={look.yawDeg === yawDeg && look.downDeg === downDeg}
                    onClick={() => setLook({ ...look, yawDeg, downDeg })}>{title}</button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1">
                {withTraffic && <button type="button" className={key}
                  onClick={() => outside({ look, magnification: 1 })}>Look closer</button>}
                <button className={key} type="button" aria-expanded={adjusting} onClick={() => adjust(!adjusting)}>Seat</button>
                <select data-inspect aria-label="Instrument" value={choice} onChange={e => select(e.target.value as Target["id"])}
                  className="h-11 max-w-32 min-w-0 rounded-md border border-border-strong bg-bg px-2 text-sm md:max-w-44">
                  {groups.filter(([, items]) => !reach || items !== lowerControls).map(([label, items]) => (
                    <optgroup key={label} label={label}>
                      {items.map(part => <option key={part.id} value={part.id}>{part.label}</option>)}
                    </optgroup>
                  ))}
                </select>
                <button ref={inspectButton} type="button" className={primary}
                  onClick={() => read(targets.find(part => part.id === choice)!, false)}>Inspect</button>
              </div>
            </>
          )}
          <button type="button" ref={alternateButton} className={key} onClick={() => presentText(!text)}>
            {text ? "Seated view" : "Text view"}
          </button>
        </div>
      )}
      {alternate ? <>
        {withTraffic && <section aria-label="Outside description" className="space-y-2 border-b border-border p-3 text-sm">
          <p>{direction(visible.look)} {description}</p>
          <div role="group" aria-label="Glance" className="flex flex-wrap gap-1">
            {glances.map(([title, yawDeg, downDeg]) => (
              <button key={title} className={key} type="button" aria-pressed={look.yawDeg === yawDeg && look.downDeg === downDeg}
                onClick={() => setLook({ ...look, yawDeg, downDeg })}>{title}</button>
            ))}
          </div>
        </section>}
        {stack && <TextStack binding={stack} initial={unit} />}
        {reach?.fallback}<TextPanel seat={seat} />
      </> : (
        <>
          {adjusting && !detail && (
            <div ref={sliders} className="bg-surface text-center">
              <EyePosition look={look} setLook={setLook} />
              <button className={key} type="button" onClick={recenter}>Reset seat and view</button>
            </div>
          )}
          <details className="border-b border-border px-3 pb-1 text-sm text-text-dim">
            <summary className="min-h-11 cursor-pointer content-center">View description and controls</summary>
            <p id={orientation} className="pb-2 text-text">{direction(visible.look)} {description}</p>
            <p id={instructions} className="pb-2">
              {activeStudy ? "Magnification is a study aid. Escape restores the previous view. " : "Tap an instrument to inspect it. "}
              Drag open space or use the arrow keys to look around. Shift with arrows moves your head.
              Page Up and Page Down move you forward and back. Home recenters. Escape returns from inspection.
              {canLean && " Lean to see around an obstruction. Sit back restores your view."}
              {reach && !activeStudy && " Touch a control or choose a group below the view. Choose Gestures to see how each control moves."}
            </p>
          </details>
        </>
      )}
    </section>
  );
}

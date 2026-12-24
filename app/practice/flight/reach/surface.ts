import { useEffect, useRef, type PointerEvent, type KeyboardEvent, type ReactNode } from "react";
import { contact, type Contact } from "@/lib/practice/flight/reach/contact";
import type { lowerControls } from "@/lib/practice/flight/interior/inspection";
import type { StackId } from "@/lib/practice/flight/interior/panel";
import { stackContact } from "@/lib/practice/flight/stack/contact";
import type { StackBinding } from "../stack/useStack";
import type { useGaze } from "../outside/controls";
import type { mountSeat } from "../outside/renderer";

export type Place = (typeof lowerControls)[number]["id"];
type Focus = (place: Place | StackId) => void;
type CanvasEvent = PointerEvent<HTMLCanvasElement>;
type Probe = ReturnType<typeof mountSeat>["surface"];
export type Reach = {
  look: number;
  stack?: StackBinding;
  close: () => void;
  clearNotice: () => void;
  graphicsLost: () => void;
  pauseToRetry: boolean;
  settled: () => void;
  start: (event: CanvasEvent, hit: Contact | "waiting", again: (x: number, y: number) => Contact | null) => void;
  dock: (view: Focus, tools?: ReactNode) => ReactNode;
  fallback: ReactNode;
};

export function ReachDock({ reach, inspect, tools }: { reach: Reach; inspect: Focus; tools?: ReactNode }) {
  return reach.dock(inspect, tools);
}

/** Reserve each pointer for its first use. A glance cannot become a switch
 * press, nor can a second finger pan out from under a control in motion. */
export function useSurface(
  gaze: ReturnType<typeof useGaze>, reach: Reach | undefined, probe: Probe, signal?: AbortSignal, unit?: StackId,
) {
  const hands = useRef(new Set<number>());
  const head = useRef<number | null>(null);
  useEffect(() => {
    const held = hands.current;
    const clear = () => { held.clear(); head.current = null; };
    signal?.addEventListener("abort", clear);
    window.addEventListener("blur", clear);
    return () => {
      clear();
      signal?.removeEventListener("abort", clear);
      window.removeEventListener("blur", clear);
    };
  }, [signal]);

  function contactAt(x: number, y: number) {
    const nearest = probe(x, y);
    if (!nearest || nearest === "waiting") return nearest;
    if (unit) return stackContact(nearest, unit);
    const { hit, camera, area, origin } = nearest;
    return contact(hit, camera, area, origin);
  }
  function release(event: CanvasEvent) {
    hands.current.delete(event.pointerId);
    if (head.current !== event.pointerId) return;
    head.current = null;
    gaze.onPointerCancel();
  }
  function captured() {
    return head.current !== null || hands.current.size > 0;
  }
  return {
    ...gaze,
    captured,
    onPointerDown(event: CanvasEvent) {
      if (head.current !== null || event.button !== 0 || event.defaultPrevented || event.metaKey
        || event.ctrlKey || event.altKey || signal?.aborted) return;
      const hit = reach && contactAt(event.clientX, event.clientY);
      if (reach && hit) {
        if (unit && hit === "waiting") {
          reach.stack?.wait(true);
        } else if (hit !== "waiting" && "kind" in hit) {
          reach.stack?.start(event, hit, (x, y) => {
            const current = contactAt(x, y);
            return current && current !== "waiting" && "control" in current ? null : current;
          });
        } else {
          reach.start(event, hit, (x, y) => {
            const current = contactAt(x, y);
            return current && current !== "waiting" && "control" in current ? current : null;
          });
        }
        event.preventDefault();
        if (event.currentTarget.hasPointerCapture(event.pointerId)) hands.current.add(event.pointerId);
      } else if (!hands.current.size) {
        gaze.onPointerDown(event);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) head.current = event.pointerId;
      }
    },
    onPointerMove(event: CanvasEvent) {
      if (head.current === event.pointerId) gaze.onPointerMove(event);
    },
    onPointerUp(event: CanvasEvent) {
      if (head.current === event.pointerId) gaze.onPointerUp(event);
      release(event);
    },
    onPointerCancel: release,
    onLostPointerCapture: release,
    onBlur() {
      reach?.stack?.cancel();
      head.current = null;
      gaze.onBlur();
    },
    onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
      if (!hands.current.size) gaze.onKeyDown(event);
      else if (!event.altKey && !event.metaKey && !event.ctrlKey
        && /^(Arrow(Up|Down|Right|Left)|Home|PageUp|PageDown|Escape)$/.test(event.key)) event.preventDefault();
    },
  };
}

import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as ReactPointer } from "react";
import {
  engage, move, release, type Actuation, type Captures, type ControlFrame, type Origin,
} from "@/lib/practice/flight/input";

type Host = Readonly<{
  active: boolean;
  /** A lifetime for the pilot's control of this seat, independent of individual commands. */
  signal?: AbortSignal;
  send: (frame: ControlFrame) => boolean;
  /** Synchronously neutralize the session's held inputs. Only the host can resume. */
  pause: () => void;
}>;
type Shortcuts = Readonly<Record<string, Actuation | "pause">>;
type Projection = Readonly<{
  drag?: (event: PointerEvent) => readonly Actuation[];
  /** A physical latch starts exactly at the shown setting. Grab without
   * resubmitting it, then send each new position once until released. */
  atRest?: boolean;
  /** For taps on a shared surface, test the original pick again at release. */
  sameTarget?: (event: PointerEvent) => boolean;
}>;
type Pointer = Projection & { target: HTMLElement; origin: Origin; last?: Actuation };
// Native radio selectors, monitor switches and volume are panel controls.
// They handle their own keys. A text-entry field still suspends the clock.
const editing = 'input:not([type=radio],[type=checkbox],[type=range]), textarea, select:not([data-inspect]), [contenteditable]:not([contenteditable="false"]), [role=textbox], [role=combobox]';
const modal = 'dialog[open], [aria-modal=true]:not(dialog, [hidden])';

function attach(host: () => Host) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const events = { signal, capture: true };
  const pointers = new Map<number, Pointer>();
  let captures: Captures = [];
  let keyTarget: HTMLElement | null = null;
  // Removing a captured, unfocused second touch target can produce neither
  // blur nor lostpointercapture until another move. Observe only during holds.
  const watch = new MutationObserver(() => {
    if (!captures.length || !available()) return;
    const lostKey = captures.some(c => c.origin.source === "keyboard") && keyTarget !== document.activeElement;
    const lostPointer = [...pointers.values()].some(p =>
      !p.target.isConnected || p.target.closest("[hidden], [inert], :disabled"));
    if (lostKey || lostPointer) pause();
  });

  // A tab switch can remove a control's layout box without disconnecting
  // its node or blurring it (for example the second of two touches).
  const size = new ResizeObserver(entries => {
    if (entries.some(entry => !entry.target.getClientRects().length &&
      [...pointers.values()].some(pointer => pointer.target === entry.target))) pause();
  });

  function clearPointers() {
    for (const [id, p] of pointers) {
      if (captures.some(c => c.origin === p.origin)) continue;
      pointers.delete(id);
      if (![...pointers.values()].some(other => other.target === p.target)) size.unobserve(p.target);
      if (p.target.hasPointerCapture(id)) p.target.releasePointerCapture(id);
    }
  }
  function interrupt(notify = true) {
    if (signal.aborted) return;
    lifetime.abort();
    watch.disconnect();
    size.disconnect();
    captures = [];
    clearPointers();
    if (notify) host().pause();
  }
  const pause = () => interrupt();

  function available() {
    if (signal.aborted || !host().active || host().signal?.aborted) return false;
    if (document.hidden || document.querySelector(modal) || document.activeElement?.closest(editing)) {
      pause();
      return false;
    }
    return true;
  }
  function accept(result: ReturnType<typeof engage>) {
    if (!result || !available()) return;
    if (!captures.length && result.captures.length) {
      watch.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ["open", "aria-modal", "hidden", "disabled", "inert"],
      });
    }
    captures = result.captures;
    if (!captures.length) watch.disconnect();
    clearPointers();
    // A rejected release must never leave a brake, starter or yoke held.
    if (result.frame && !host().send(result.frame)) pause();
  }

  function pointer(event: ReactPointer<HTMLElement>, actions: readonly Actuation[], projection: Projection = {}) {
    if (event.button !== 0 || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || pointers.has(event.pointerId) || !available()) return;
    const origin: Origin = { source: event.pointerType === "touch" ? "touch" : "pointer", id: event.pointerId };
    const target = event.currentTarget;
    const tap = !projection.drag && actions.every(a => a.kind !== "hold");
    const result = engage(captures, origin, actions, tap);
    event.preventDefault();
    if (!result) return;
    if (!captures.length) target.focus({ preventScroll: true });
    if (!available()) return;
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      pause();
      return;
    }
    const last = projection.atRest && projection.drag && actions.length === 1 && actions[0].kind === "set"
      ? actions[0] : undefined;
    size.observe(target);
    pointers.set(event.pointerId, {
      origin, target, last, drag: projection.drag, sameTarget: tap ? projection.sameTarget : undefined,
    });
    accept(last ? { ...result, frame: null } : result);
  }
  window.addEventListener("pointermove", event => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    if (!(event.buttons & 1) || !p.target.isConnected) return pause();
    if (p.drag && available()) {
      const next = p.drag(event);
      const result = move(captures, p.origin, next);
      if (!result) return pause();
      if (p.last) {
        const a = next[0];
        if ("value" in a && "value" in p.last && a.kind === p.last.kind
          && a.control === p.last.control && a.value === p.last.value) return;
        p.last = a;
      }
      accept(result);
    }
  }, events);
  window.addEventListener("pointerup", event => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const inside = p.target.contains(hit) && (p.sameTarget?.(event) ?? true);
    accept(release(captures, p.origin, inside));
  }, events);
  for (const type of ["pointercancel", "lostpointercapture"] as const) {
    window.addEventListener(type, event => {
      if (pointers.has(event.pointerId)) pause();
    }, events);
  }

  // Keys are claimed only at an explicitly bound, focused control. Global
  // key-up observes existing holds only and never suppresses native behavior.
  function key(event: KeyboardEvent<HTMLElement>, action: Actuation, shortcuts: Shortcuts) {
    if (event.defaultPrevented || event.target !== event.currentTarget || event.target !== document.activeElement
      || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const command = event.key === " " || event.key === "Enter" ? action : shortcuts[event.key];
    if (!command || !available()) return;
    event.preventDefault();
    if (event.repeat) return;
    if (command === "pause") return pause();
    keyTarget = event.currentTarget;
    accept(engage(captures, { source: "keyboard", id: event.code || event.key }, [command]));
  }
  window.addEventListener("keyup", event => {
    const claim = captures.find(c => c.origin.source === "keyboard" && c.origin.id === (event.code || event.key));
    if (claim) accept(release(captures, claim.origin));
  }, events);
  function activate(action: Actuation) {
    // Semantic activation without keyboard or pointer events never latches a spring.
    const origin: Origin = { source: "activation", id: 0 };
    accept(engage(captures, origin, [action]));
    accept(release(captures, origin));
  }
  for (const type of ["blur", "pagehide", "orientationchange", "gamepadconnected", "gamepaddisconnected"]) {
    window.addEventListener(type, pause, { signal });
  }
  screen.orientation?.addEventListener("change", pause, { signal });
  window.matchMedia("(pointer: coarse)").addEventListener("change", pause, { signal });
  navigator.mediaDevices?.addEventListener("devicechange", pause, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); }, events);
  document.addEventListener("focusout", () => { if (captures.length) pause(); }, events);
  document.addEventListener("focusin", event => {
    if (event.target instanceof Element && (event.target.closest(editing) || event.target.closest(modal))) pause();
  }, events);
  host().signal?.addEventListener("abort", () => interrupt(false), { signal });

  return {
    pointer, key, activate, pause,
    dispose: () => interrupt(captures.length > 0 && host().active && !host().signal?.aborted),
  };
}

/** Bind visible buttons or pass one picked control and a projection to pointer().
 * Keep the same binding while the seat remains active. No document shortcuts. */
export function useControlInput(options: Host) {
  const host = useRef(options);
  const current = useRef<ReturnType<typeof attach> | null>(null);
  const { active, signal } = options;
  useLayoutEffect(() => { host.current = options; });
  useLayoutEffect(() => {
    if (!active || signal?.aborted) return;
    const binding = attach(() => host.current);
    current.current = binding;
    return () => {
      current.current = null;
      binding.dispose();
    };
  }, [active, signal]);

  const seat = () => active && !signal?.aborted ? current.current : null;
  return {
    pointer(event: ReactPointer<HTMLElement>, actions: readonly Actuation[], projection?: Projection) {
      seat()?.pointer(event, actions, projection);
    },
    button(action: Actuation, shortcuts: Shortcuts = {}) {
      return {
        type: "button" as const,
        disabled: !active,
        onPointerDown: (e: ReactPointer<HTMLButtonElement>) => seat()?.pointer(e, [action]),
        onKeyDown: (e: KeyboardEvent<HTMLElement>) => seat()?.key(e, action, shortcuts),
        onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
          if (e.detail === 0 && !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
            seat()?.activate(action);
          }
        },
      };
    },
    pause: () => seat()?.pause(),
  };
}

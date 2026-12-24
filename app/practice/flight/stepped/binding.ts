import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import type { CockpitCommand } from "@/lib/practice/flight/cockpit";
import { engage, release, type Actuation, type Source } from "@/lib/practice/flight/input";
import { stepMs } from "@/lib/practice/flight/session";
import type { FlightControls } from "../FlightRoom";
import { useControlInput } from "../ControlInput";
import type { Binding } from "../cockpit/Handling";

type Station = Pick<FlightControls<unknown, CockpitCommand>, "input" | "steps">;
type Tap = { button: HTMLElement; action: Actuation; source: Source; id: number };

function sameAction(a: Actuation, b: Actuation) {
  if ("value" in a) return "value" in b && a.kind === b.kind && a.control === b.control && a.value === b.value;
  return a.kind === "trim" ? b.kind === "trim" && a.step === b.step : a.kind === b.kind;
}

/** Use the same physical press and release as a real-time grip. The clock
 * owns the interval between them, including any interruption. */
export function applyStep({ input, steps }: Station, action: Actuation, source: Source) {
  if (!input || input.signal.aborted || !steps) return;
  const origin = { source, id: 0 };
  const pressed = engage([], origin, [action]);
  if (!pressed?.frame) return input.pause();
  const on = { kind: "control" as const, frame: pressed.frame };
  const off = release(pressed.captures, origin)?.frame;
  if (action.kind === "hold" && !off) return input.pause();
  const accepted = off ? steps.hold(on, { kind: "control", frame: off }) : input.enqueue(on);
  if (!accepted && !input.signal.aborted) input.pause();
}

function eligible(event: KeyboardEvent<HTMLElement> | MouseEvent<HTMLElement>) {
  return !event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    && !document.hidden && !document.querySelector('dialog[open], [aria-modal="true"]:not(dialog, [hidden])')
    && event.currentTarget.getClientRects().length > 0 && !event.currentTarget.closest('[inert], [hidden], :disabled');
}

// The same binding feeds the instrument station and the always-available
// pedal / flight strip. Stepping never captures a pointer or watches keyup.
export function usePilotControls(station: Station): Binding {
  const { input, steps } = station;
  const live = useControlInput({
    active: !!input && !steps, signal: input?.signal,
    send: frame => input?.enqueue({ kind: "control", frame }) ?? false, pause: () => input?.pause(),
  });
  const tap = useRef<Tap | null>(null);
  // A new interval or duration cancels a tap. A progressing clock alone
  // must not drop a brake input made while an advance is still under way.
  useLayoutEffect(() => () => { tap.current = null; }, [input?.signal, steps?.ticks]);
  if (!steps) return live;
  return {
    ...live,
    pause: () => input?.pause(),
    button(action, shortcuts = {}) {
      return {
        type: "button" as const, disabled: !input || input.signal.aborted,
        "aria-description": action.kind === "hold" ?
          "One press holds for " + steps.ticks * stepMs / 1000 + " s, then releases for " + stepMs / 1000 + " s." : undefined,
        onKeyDown(event: KeyboardEvent<HTMLElement>) {
          if (event.target !== event.currentTarget || event.currentTarget !== document.activeElement
            || event.nativeEvent.isComposing || !eligible(event)) return;
          const command = event.key === "Enter" || event.key === " " ? action : shortcuts[event.key];
          // Glances are local, untimed changes of view.
          if (!command || command !== "pause" && (command.kind === "reset-view"
            || command.kind === "hold" && command.control === "look")) return;
          event.preventDefault();
          if (event.repeat) return;
          if (command === "pause") input?.pause();
          else applyStep(station, command, "keyboard");
        },
        onPointerDown(event: PointerEvent<HTMLButtonElement>) {
          if (!event.isPrimary || event.button !== 0 || !eligible(event)) return;
          tap.current = { button: event.currentTarget, action, id: event.pointerId,
            source: event.pointerType === "touch" ? "touch" : "pointer" };
        },
        onPointerCancel(event: PointerEvent<HTMLButtonElement>) {
          if (tap.current?.id === event.pointerId) tap.current = null;
        },
        onClick(event: MouseEvent<HTMLButtonElement>) {
          const start = tap.current;
          tap.current = null;
          if (!eligible(event)) return;
          if (event.detail === 0) return applyStep(station, action, "activation");
          if (start?.button === event.currentTarget && sameAction(start.action, action)
            && start.button.contains(document.elementFromPoint(event.clientX, event.clientY))) {
            applyStep(station, action, start.source);
          }
        },
      };
    },
  };
}

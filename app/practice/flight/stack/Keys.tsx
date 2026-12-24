import type { KeyboardEvent, ReactNode } from "react";
import type { DialId, KeyId } from "@/lib/practice/flight/indications";
import { atStop } from "@/lib/practice/flight/stack";
import { label } from "../../avionics/styles";
import type { StackBinding } from "./useStack";

export const key = "min-h-[44px] min-w-[44px] rounded-md border border-border-strong bg-[#1b2630] px-1 text-sm font-medium hover:bg-[#283846] active:bg-bg aria-pressed:border-[#76cfd8] aria-pressed:bg-[#103339] aria-pressed:text-[#a8f4fb] data-[held=true]:border-accent data-[held=true]:bg-accent-wash disabled:opacity-50";
export const pair = "grid grid-cols-1 gap-1 @min-[17rem]:grid-cols-2";
export const row = "flex flex-wrap items-center justify-center gap-1";

function discrete(event: KeyboardEvent) {
  if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
}

type PushProps = {
  binding: StackBinding;
  id: KeyId;
  name: string;
  toggled?: boolean;
  children?: ReactNode;
};
export function Push({ binding, id, name, toggled, children }: PushProps) {
  return (
    <button type="button" className={key + " px-2"} aria-label={name} aria-pressed={toggled}
      data-held={binding.paint.pressed === id} onKeyDown={discrete}
      onClick={() => binding.command({ kind: "press", id })}>{children ?? name}</button>
  );
}

type RotaryProps = {
  binding: StackBinding;
  id: DialId;
  name: string;
  value: string;
  unit: string;
};
export function Rotary({ binding, id, name, value, unit }: RotaryProps) {
  const angle = binding.paint.positions[id];
  function step(direction: -1 | 1) {
    if (!atStop(id, angle, direction)) binding.command({ kind: "turn", id, direction });
  }
  function turn(event: KeyboardEvent) {
    discrete(event);
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : null;
    if (direction) {
      event.preventDefault();
      if (!event.repeat) step(direction);
    }
    if (id === "volume" && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      if (!event.repeat) binding.command({ kind: "com", action: { kind: "volume", volume: event.key === "End" ? 100 : 0 } });
    }
  }
  const edge = (direction: -1 | 1) => (
    <button type="button" className={key + " text-lg aria-disabled:opacity-50"} aria-label={(direction > 0 ? "Increase " : "Decrease ") + unit}
      aria-disabled={atStop(id, angle, direction)} onClick={() => step(direction)}>
      {direction > 0 ? "+" : "−"}
    </button>
  );
  return (
    <div role="group" aria-label={unit + " · " + value} onKeyDown={turn}
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 text-center">
      {edge(-1)}
      <span aria-live="polite" aria-atomic="true">
        <span className={label + " block tracking-normal!"}>{name}</span>
        <span className={binding.selected === id ? "text-sm text-accent-bright" : "text-sm"}>{value}</span>
      </span>
      {edge(1)}
    </div>
  );
}

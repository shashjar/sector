import type { ReactNode } from "react";
import type { DialId, InstrumentCommand, KeyId } from "@/lib/practice/flight/indications";
import { key, label } from "../../avionics/styles";

export type Dispatch = (command: InstrumentCommand) => void;
export const button = key + " min-w-[44px] px-1! focus-visible:outline-2 focus-visible:outline-accent";

export function Press({ id, name, dispatch, disabled, children }: {
  id: KeyId; name: string; dispatch: Dispatch; disabled?: boolean; children?: ReactNode;
}) {
  return (
    <button type="button" disabled={disabled} className={button} aria-label={children ? name : undefined}
      onKeyDown={e => { if (e.repeat && e.key === "Enter") e.preventDefault(); }}
      onClick={() => dispatch({ kind: "press", id })}>{children ?? name}</button>
  );
}

export function Dial({ id, name, value, dispatch, min, max }: {
  id: DialId; name: string; value?: string; dispatch: Dispatch; min?: boolean; max?: boolean;
}) {
  function step(direction: -1 | 1) {
    dispatch({ kind: "turn", id, direction });
  }
  return (
    <div className="flex min-w-0 items-center justify-between rounded-lg bg-bg/60"
      onKeyDown={e => {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") step(1);
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") step(-1);
        else return;
        e.preventDefault();
      }}>
      <button type="button" aria-label={"Decrease " + name} className={button} disabled={min}
        onClick={() => step(-1)}>−</button>
      <div className="text-center">
        <p className={label + (value ? " tracking-normal!" : " normal-case!")}>{name}</p>
        {value && <output aria-label={name} className="block font-mono text-sm">{value}</output>}
      </div>
      <button type="button" aria-label={"Increase " + name} className={button} disabled={max}
        onClick={() => step(1)}>+</button>
    </div>
  );
}

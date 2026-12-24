import { lazy, useState } from "react";
import type { OutboundSeat, Stage } from "@/lib/practice/flight/outboundPhase";
import type { InboundCommand, InboundSeat } from "@/lib/practice/flight/inboundPhase";
import { ArrivalStrip, StandbyPriority } from "../Inbound";
import { useControlInput } from "../ControlInput";
import { clock, Slot, type FlightControls } from "../FlightRoom";
import { useRadioStack } from "../stack/entry";
import styles from "../ramp/ramp.module.css";
import { Card, Route } from "./Book";
import { Handling, mode } from "./Handling";
import { lastCall, Radio, towerState } from "./Radio";

export type Controls = FlightControls<OutboundSeat, InboundCommand> & (
  | { stage: Stage; canReturn: boolean }
  | { stage: "inbound"; seat: InboundSeat }
);
const Deck = lazy(() => import("../reach/ReachDeck").then(m => ({ default: m.ReachDeck })));
const tabs = ["Radio", "Chart", "Card"] as const;
type Tab = typeof tabs[number];
const tab = "min-h-11 min-w-11 flex-1 rounded-md border border-transparent text-sm text-text-dim aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-text";

const titles: Record<Stage, string> = {
  hold: "Bravo", entry: "Runway entry", aligned: "Aligned on 27", rolling: "Rolling", rejecting: "Rejecting",
  climbing: "In flight", cruise: "In flight", exercise: "Climb exercise", return: "Return planned", stopped: "Stopped",
};

function Receiver({ controls, radio }: { controls: Controls; radio: () => void }) {
  const { stage, seat, review, tick } = controls;
  const latest = lastCall(controls);
  const { monitoring, label } = towerState(seat);
  const station = monitoring ? "Tower 119.850" : label;
  const recent = latest && tick - latest.tick < 20 * 20;
  const landing = !seat.limitation && controls.stage === "inbound" && controls.seat.arrival.landed;
  return <div className="flex flex-wrap items-center justify-between gap-x-2 px-2 text-sm">
    {landing ? <>
      <span role="status" className="text-[#a8f4fb]">Touchdown · Review before rollout</span>
      <button onClick={review} className="min-h-11 px-2 underline">Review</button>
    </> : seat.limitation ? <>
      <p role="alert" className="flex-1 basis-44 py-1 text-accent-bright">{seat.limitation}</p>
      <button onClick={review} className="min-h-11 px-2 underline">Review</button>
    </> : <>
      <span className="font-mono text-xs text-text-dim">{stage === "inbound" ? "Arrival" : titles[stage]}</span>
      <button className="min-h-11 min-w-0 flex-1 basis-36 py-1 text-left" onClick={radio}>
        <span role="log" aria-label="Latest Tower channel receipt">
          {latest ? <span key={latest.tick}>
            <span className="mr-2 font-mono text-xs text-[#acf2ff]">Heard {clock(latest.tick)}</span>
            {recent ? [latest.notice, latest.text].filter(Boolean).join(" · ") : station + " · Open Radio"}
          </span> : <span className="text-[#acf2ff]">{station} · Open Radio</span>}
        </span>
      </button>
      {seat.notice && <span className="py-1 text-accent-bright" role="status">{seat.notice}</span>}
    </>}
  </div>;
}

// The aircraft and all three work surfaces stay mounted. Each editor has
// one owner. No shared keyboard shortcuts are active while the pilot types.
export function FlightDeck(controls: Controls) {
  const { input, seat } = controls;
  const { stack, editor } = useRadioStack(controls, "Use Your call on Radio for typed calls",
    controls.stage === "inbound" ? <StandbyPriority controls={controls} /> : null);
  const [selected, select] = useState<Tab>("Radio");
  const [front, show] = useState(true);
  const editing = controls.editing && !editor;
  const view = front && !editing;
  const binding = useControlInput({
    active: !!input, signal: input?.signal,
    send: frame => input?.enqueue({ kind: "control", frame }) ?? false, pause: () => input?.pause(),
  });
  function open(name: Tab) { show(false); select(name); }
  function buttons(small: boolean) {
    return <>
      {small && <button className={tab} onClick={() => show(true)} aria-pressed={view}>Cockpit</button>}
      {tabs.map(name => <button key={name} className={tab}
        aria-pressed={(!small || !view) && selected === name} onClick={() => open(name)}>{name}</button>)}
    </>;
  }
  function pane(name: Tab) {
    return (name === selected ? "min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-3" : "hidden");
  }
  return <div className={styles.room + " [--controls-min:264px]"} onKeyDown={e => {
    if (e.repeat && e.key === "Enter" && e.target instanceof HTMLButtonElement) e.preventDefault();
  }}>
    {editor}
    {!editing && <div className={styles.tabs + " flex shrink-0 gap-1 border-b border-border p-1 lg:hidden"}
      role="group" aria-label="Station" onPointerDown={e => e.preventDefault()}>{buttons(true)}</div>}
    <div className={styles.workspace + " min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]"}>
      <div className={styles.view + " h-full min-h-0 overflow-y-auto" + (view ? "" : " max-lg:hidden")}>
        <Slot name="Cockpit">
          {seat.picture ?
            <Deck seat={seat.picture} settings={seat.settings} input={input} stack={stack}
              controlsBinding={binding} initialLook={{ eyeM: [-.06, -.28, 1.66], yawDeg: 0, downDeg: 26 }}
              traffic={seat.targets} handling={controls.stage === "inbound" ? "approach" : mode(controls)} />
            : <p role="status">Cockpit unavailable. Use the instrument scan and Radio.</p>}
        </Slot>
      </div>
      <aside aria-label="Kneeboard" className={"h-full min-h-0 flex-col border-border lg:border-l" + (view ? " hidden lg:flex" : " flex")}>
        {!editing && <div className="hidden shrink-0 gap-1 border-b border-border p-1 lg:flex"
          role="group" aria-label="Kneeboard tabs" onPointerDown={e => e.preventDefault()}>{buttons(false)}</div>}
        <div className={pane("Radio")}><Radio controls={{ ...controls, editing: editing && selected === "Radio" }} stack={stack} /></div>
        <div className={pane("Chart")}><Route controls={controls} /></div>
        <div className={pane("Card")}><Card controls={{ ...controls, editing: editing && selected === "Card" }} /></div>
      </aside>
    </div>
    {!editing && <div className={styles.tools}>
      <div className={styles.radio + " border-t border-border bg-surface"}>
        <Receiver controls={controls} radio={() => open("Radio")} />
      </div>
      {controls.stage === "inbound" && !seat.limitation && !controls.seat.arrival.landed &&
        <ArrivalStrip controls={controls} />}
      {!(controls.stage === "inbound" && controls.seat.arrival.landed) &&
        <Handling controls={controls} binding={binding} />}
    </div>}
  </div>;
}

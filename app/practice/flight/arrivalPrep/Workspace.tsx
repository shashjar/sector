import { lazy, useState } from "react";
import { mhz } from "@/lib/practice/avionics";
import { atis, tower, working, type Command, type Seat } from "@/lib/practice/flight/arrivalPrep";
import { useControlInput } from "../ControlInput";
import { Slot, type FlightControls } from "../FlightRoom";
import { AirborneHandling } from "../outbound/Handling";
import styles from "../ramp/ramp.module.css";
import { useRadioStack } from "../stack/entry";
import { Channel, Receiver, Reception } from "./Channel";
import { Pad } from "./Pad";

export type Controls = FlightControls<Seat, Command>;
const Deck = lazy(() => import("../reach/ReachDeck").then(m => ({ default: m.ReachDeck })));
const tabs = ["Radio", "Copy", "Field"] as const;
type Tab = typeof tabs[number];
const tab = "min-h-11 min-w-11 flex-1 rounded-md border border-transparent text-sm text-text-dim aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-text";
const channels = [["Working", working], ["ATIS", atis], ["Tower", tower]] as const;

export function Directory() {
  return <section className="rounded-lg border border-border-strong bg-surface-2 px-4 py-3">
    <h2 className="mb-2 flex flex-wrap justify-between gap-1 font-semibold">
      Alder Bend
      <span className="font-mono text-xs font-normal text-text-dim">Fictional · MHz</span>
    </h2>
    <dl>{channels.map(([label, k]) => <div key={k} className="flex flex-wrap justify-between gap-2 border-t border-border py-2">
      <dt className="text-text-dim">{label}</dt>
      <dd className="font-mono text-[#a8f4fb]">{mhz(k)}</dd>
    </div>)}</dl>
  </section>;
}

export function Workspace(controls: Controls) {
  const { seat, input } = controls;
  const { stack, editor } = useRadioStack(controls, "Use Your call on Radio for typed calls");
  const binding = useControlInput({
    active: !!input, signal: input?.signal,
    send: frame => input?.enqueue({ kind: "control", frame }) ?? false, pause: () => input?.pause(),
  });
  const [selected, select] = useState<Tab>("Radio");
  const [front, show] = useState(true);
  const editing = controls.editing && !editor;
  const view = front && !editing;
  function open(name: Tab) { show(false); select(name); }
  function tabsFor(mobile: boolean) {
    return <div className={mobile ? styles.tabs + " flex shrink-0 gap-1 border-b border-border p-1 lg:hidden"
      : "hidden shrink-0 gap-1 border-b border-border p-1 lg:flex"}
      role="group" aria-label="Flight station" onPointerDown={e => e.preventDefault()}>
      {mobile && <button className={tab} aria-pressed={view} onClick={() => show(true)}>Cockpit</button>}
      {tabs.map(t => <button key={t} className={tab} aria-pressed={(!mobile || !view) && selected === t}
        onClick={() => open(t)}>{t}</button>)}
    </div>;
  }
  const pane = (name: Tab) => name === selected ? "min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-3" : "hidden";
  const { picture, reading, settings, targets, leveling } = seat;

  return <div className={styles.room + " [--controls-min:264px]"} onKeyDown={e => {
    if (e.repeat && e.key === "Enter" && e.target instanceof HTMLButtonElement) e.preventDefault();
  }}>
    {editor}
    {!editing && tabsFor(true)}
    <div className={styles.workspace + " min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]"}>
      <div inert={editing} className={styles.view + " h-full min-h-0 overflow-y-auto" + (view ? "" : " max-lg:hidden")}>
        <Slot name="Cockpit">
          {picture ? <Deck seat={picture} settings={settings} input={input} stack={stack} controlsBinding={binding}
            initialLook={{ eyeM: [-.06, -.28, 1.66], yawDeg: 0, downDeg: 18 }} traffic={targets} handling="flight" />
            : <p role="status">Cockpit unavailable. Use the instrument scan and Radio.</p>}
        </Slot>
      </div>
      <aside aria-label="Kneeboard" className={"h-full min-h-0 flex-col border-border lg:border-l" + (view ? " hidden lg:flex" : " flex")}>
        {!editing && tabsFor(false)}
        <div className={pane("Radio")}>
          <Channel controls={{ ...controls, editing: editing && selected === "Radio" }} stack={stack} />
        </div>
        <div className={pane("Copy")}>
          {editing && <Reception seat={seat} />}
          <Pad {...controls} editing={editing && selected === "Copy"} />
          {!editing && <Reception seat={seat} />}
        </div>
        <div className={pane("Field")}>
          <div className="space-y-3 text-sm leading-relaxed">
            <Directory />
            <p>Start over the dam. Maintain 3,000 ft MSL northbound, 357° magnetic. Your tentative plan is for 27 at Alder Bend.</p>
            <p>Listen for text on the selected receivers. A broadcast can arrive in fragments. Earlier words remain in Heard in text. Review the copy you bring to the first Tower call.</p>
            <p className="text-text-dim">Airborne controls include yoke, throttle and trim. Level wings applies a roll input only. No live weather, microphone or approach authority.</p>
          </div>
        </div>
      </aside>
    </div>
    {!editing && <div className={styles.tools}>
      <div className={styles.radio + " border-t border-border bg-surface"}>
        <Receiver controls={controls} open={() => open("Radio")} />
      </div>
      <AirborneHandling tick={controls.tick} binding={binding} reading={reading} settings={settings}
        leveling={leveling} level={input && (() => input.enqueue({ kind: "wingsLevel" }))} />
    </div>}
  </div>;
}

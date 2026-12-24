import { useState, type ReactNode } from "react";
import type { HomeCommand } from "@/lib/practice/flight/homePhase";
import type { OutboundSeat } from "@/lib/practice/flight/outboundPhase";
import type { Binding } from "../cockpit/Handling";
import { Slot, type FlightControls } from "../FlightRoom";
import styles from "../ramp/ramp.module.css";
import { useRadioStack } from "../stack/entry";
import type { StackConnection } from "../stack/useStack";
import { usePilotControls } from "../stepped/binding";
import { Deck, type DeckProps } from "../stepped/Deck";

const tabs = ["Radio", "Chart", "Card"] as const;
type Tab = typeof tabs[number];
const tab = "min-h-11 min-w-11 flex-1 rounded-md border border-transparent text-sm text-text-dim aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-text";

export type Layout = Pick<DeckProps, "handling" | "assistance"> & {
  controls: FlightControls<OutboundSeat, HomeCommand>;
  priority?: ReactNode;
  voice?: (cockpit: boolean) => ReactNode;
  radio: (stack: StackConnection, editing: boolean) => ReactNode;
  chart: ReactNode;
  // Replacing a field or a card starts that sheet at the top without
  // remounting the radios, the aircraft or a pilot's current grip.
  cardPage?: string;
  chartPage?: string;
  card: (editing: boolean) => ReactNode;
  receiver: (radio: () => void) => ReactNode;
  strip: (binding: Binding, open: (tab: Tab) => void) => ReactNode;
};

// Keep the same stack, aircraft, camera and physical controls mounted
// while a lesson changes the chart, controller or airport underneath them.
export function SharedDeck(layout: Layout) {
  const { controls } = layout;
  const { input, seat } = controls;
  const { stack, editor } = useRadioStack(controls, "Use Your call on Radio for typed calls", layout.priority);
  const [selected, select] = useState<Tab>("Radio");
  const [front, show] = useState(true);
  const editing = controls.editing && !editor;
  const view = front && !editing;
  const binding = usePilotControls(controls);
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
  // At 568 × 320 the centerline reference must fit its scan cell above
  // the pedals while the full cancellation is still on the receiver.
  return <div data-steps={controls.steps ? "" : undefined} className={styles.room + " [--controls-min:290px]"} onKeyDown={e => {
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
              holdTicks={controls.steps?.ticks}
              assistance={layout.assistance}
              controlsBinding={binding} initialLook={{ eyeM: [-.06, -.28, 1.66], yawDeg: 0, downDeg: 26 }}
              traffic={seat.targets} handling={layout.handling} />
            : <p role="status">Cockpit unavailable. Use the instrument scan and Radio.</p>}
        </Slot>
      </div>
      <aside aria-label="Kneeboard" className={"h-full min-h-0 flex-col border-border lg:border-l" + (view ? " hidden lg:flex" : " flex")}>
        {!editing && <div className="hidden shrink-0 gap-1 border-b border-border p-1 lg:flex"
          role="group" aria-label="Kneeboard tabs" onPointerDown={e => e.preventDefault()}>{buttons(false)}</div>}
        <div className={pane("Radio")}>
          {selected === "Radio" && !editing && layout.voice?.(view)}
          {layout.radio(stack, editing && selected === "Radio")}
        </div>
        <div className={pane("Chart")} key={"chart-" + layout.chartPage}>{layout.chart}</div>
        <div className={pane("Card")} key={"card-" + layout.cardPage}>{layout.card(editing && selected === "Card")}</div>
      </aside>
    </div>
    {!editing && <div className={styles.tools}>
      <div className={styles.radio + " border-t border-border bg-surface"}>
        {layout.receiver(() => open("Radio"))}
      </div>
      {layout.strip(binding, open)}
    </div>}
  </div>;
}

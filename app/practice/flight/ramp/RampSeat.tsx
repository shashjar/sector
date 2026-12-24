import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import type { Targets } from "@/lib/practice/flight/trafficView";
import { clock, Slot } from "../FlightRoom";
import type { Binding } from "../cockpit/Handling";
import { usePilotControls } from "../stepped/binding";
import { Deck } from "../stepped/Deck";
import { useRadioStack } from "../stack/entry";
import { ParkedRadio, TaxiCaptions } from "../ParkedLesson";
import { key } from "../../avionics/styles";
import { motion } from "./motion";
import { TaxiBar, type Controls } from "./TaxiBar";
import { interruptedSince } from "./cue";
import { Chart } from "./Chart";
import { Checks } from "./Checks";
import styles from "./ramp.module.css";

const tabs = ["Radio", "Diagram", "Checks"] as const;
type Tab = (typeof tabs)[number];
const tab = "min-h-[44px] min-w-[44px] flex-1 rounded-md border border-transparent text-sm text-text-dim aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-text";

type Props = Controls & {
  departure?: ReactNode;
  voice?: (cockpit: boolean) => ReactNode;
  traffic?: Targets;
  turnaround?: { reminder: ReactNode; prepare: (binding: Binding) => ReactNode };
};

function Advisory({ controls, open }: { controls: Props; open: (tab: Tab) => void }) {
  const { seat, input } = controls;
  const latest = seat.captions.findLast(c => c.channelKHz === services.ground.channelKHz);
  const final = seat.hold === "b" || seat.hold === "c";
  if (seat.phase === "suspended") return (
    <p role="alert" className="p-2 text-sm text-accent-bright">{seat.limitation} Choose Stop to review.</p>
  );
  if (final) return (
    <div className="flex flex-wrap items-center justify-between gap-1 p-1.5">
      <p className="text-sm">Stopped on {seat.hold === "b" ? "Bravo" : "Charlie"} before 27 · No runway entry
        {seat.hold === "b" && !seat.runup && " · Run-up skipped"}</p>
      {seat.hold === "b" && controls.departure}
      {!controls.turnaround && <button className={key} onClick={controls.review}>Review taxi</button>}
    </div>
  );
  if (seat.phase === "cold") return (
    <button className="min-h-11 w-full px-3 text-left text-sm text-text-dim" onClick={() => open("Checks")}>
      <span className="text-[#acf2ff]">Cold cockpit · </span>
      {seat.starter === "idle" ? "Use Checks to explore or switch to a running example." :
        seat.starter === "withheld" ? "Start withheld · See Checks" :
        seat.starter === "cranking" ? "Cranking…" : "Cranking interrupted · See Checks"}
    </button>
  );
  if (seat.canRunup || seat.runup?.call === "pending") return (
    <button className="min-h-11 w-full px-3 text-left text-sm text-accent-bright" onClick={() => open("Checks")}>
      {seat.canRunup ? "Stopped on the Bravo pad · Open Checks" : "Practice interruption · Open Checks"}
    </button>
  );
  return (
    <div className="flex flex-wrap items-start gap-x-2 px-2">
      <button className="min-h-11 min-w-0 flex-1 basis-40 py-1 text-left text-sm" onClick={() => open("Radio")}>
        <span className="mr-2 font-mono text-xs text-[#acf2ff]">{latest ? "Heard " + clock(latest.tick) : "Radio"}</span>
        {latest ? [latest.notice, latest.text].filter(Boolean).join(" · ")
          : controls.turnaround?.reminder ?? "Copy ATIS and call Ground from the ramp."}
      </button>
      {seat.hold === "west" && (seat.canWait || seat.waiting ?
        <button className={key} disabled={!seat.canWait || !input}
          onClick={() => input?.enqueue({ kind: "wait" })}>{seat.waiting ? "Waiting…" : "Wait here"}</button> :
        interruptedSince(seat) ? <button className={key + " text-[#ffda99]!"} onClick={() => open("Radio")}>Check Radio</button>
        : <button className={key} onClick={() => open("Diagram")}>Review route</button>)}
    </div>
  );
}

// The chart, pilot copy and controls remain mounted while switching views.
// One input binding owns the airplane across the canvas and the pedal bar.
export function RampSeat(controls: Props) {
  const { seat, input } = controls;
  const { stack, editor } = useRadioStack(controls);
  const [selected, select] = useState<Tab>(seat.phase === "cold" ? "Checks" : "Radio");
  const [cockpit, show] = useState(true);
  const editing = controls.editing && !editor;
  const binding = usePilotControls(controls);
  const map = useRef<HTMLDivElement>(null);
  // A hidden scroll container ignores scrollTo. Recenter when the chart
  // becomes visible, and when the pilot requests it again from a drawing.
  useLayoutEffect(() => {
    if (selected === "Diagram" && !cockpit) map.current?.scrollTo({ top: 0 });
  }, [selected, cockpit]);
  function open(id: Tab) {
    if (id === "Diagram" && selected === id && !cockpit) map.current?.scrollTo({ top: 0 });
    select(id);
    show(false);
  }
  const terminal = seat.hold === "b" || seat.hold === "c";
  const arrived = useRef(false);
  useLayoutEffect(() => {
    if (terminal && !arrived.current) input?.pause();
    arrived.current = terminal;
  }, [input, terminal]);
  const view = cockpit && !editing;
  const workspace = (id: Tab) => "min-h-0 flex-1 overflow-y-auto overscroll-contain p-3" + (selected === id ? "" : " hidden");
  return (
    <div data-steps={controls.steps ? "" : undefined} className={styles.room} onKeyDown={event => {
      // A held Enter must not cancel a turn it just engaged, or activate
      // a second checklist decision when focus advances to the next item.
      if (event.repeat && event.key === "Enter" && event.target instanceof HTMLButtonElement) event.preventDefault();
    }}>
      {editor}
      <TaxiCaptions seat={seat} />
      {!editing && <div role="group" aria-label="Station" className={styles.tabs + " flex shrink-0 gap-1 border-b border-border p-1 lg:hidden"}
        onPointerDown={e => { if (seat.settings.controls.brake) e.preventDefault(); }}>
        <button className={tab} aria-pressed={view} onClick={() => show(true)}>Cockpit</button>
        {tabs.map(id => <button key={id} className={tab} aria-pressed={!view && id === selected}
          onClick={() => open(id)}>{id}</button>)}
      </div>}
      <div className={styles.workspace + " min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]"}>
        <div className={styles.view + " h-full min-h-0 overflow-y-auto" + (view ? "" : " max-lg:hidden")}>
          <Slot name="Cockpit">
            {seat.picture ? <Deck seat={seat.picture} settings={seat.settings} input={input} stack={stack} traffic={controls.traffic}
              holdTicks={controls.steps?.ticks} assistance={seat.turning ? "turn" : undefined}
              controlsBinding={binding} initialLook={{ eyeM: [-0.06, -0.28, 1.66], yawDeg: 0, downDeg: 26 }} /> :
              <p role="status">Cockpit unavailable. Use Diagram for the overhead view.</p>}
          </Slot>
        </div>
        <div className={"h-full min-h-0 flex-col border-border bg-bg lg:border-l" + (view ? " hidden lg:flex" : " flex")}>
          {!editing && <div role="group" aria-label="Kneeboard tabs" className="hidden shrink-0 gap-1 border-b border-border p-1 lg:flex"
            onPointerDown={e => { if (seat.settings.controls.brake) e.preventDefault(); }}>
            {tabs.map(id => <button key={id} className={tab} aria-pressed={selected === id}
              onClick={() => open(id)}>{id}</button>)}
          </div>}
          <aside aria-label="Communication" className={workspace("Radio")}>
            {!editing && (seat.phase === "ramp" || seat.canRunup) && controls.turnaround?.prepare(binding)}
            {selected === "Radio" && !editing && controls.voice?.(view)}
            <ParkedRadio {...controls} editing={editing && selected === "Radio"} edit={() => { open("Radio"); controls.edit(); }}
              taxi={{ location: motion(seat.surface).location, brake: seat.settings.controls.parkingBrake, cold: seat.phase === "cold" }} />
            <p className="mt-4 text-xs text-text-dim">Text only · Use Diagram to draw the route and mark the stop. Ask for a repeat if unsure.</p>
          </aside>
          <div ref={map} className={workspace("Diagram")}><Chart controls={controls} /></div>
          <div className={workspace("Checks")}><Checks controls={controls} /></div>
        </div>
      </div>
      {!editing && <div className={styles.tools}>
        <div data-handoff={terminal && !controls.running && controls.departure ? "" : undefined}
          className={styles.radio + " border-t border-border bg-surface"}>
          {seat.parkingNotice && <p role="status" className="px-2 pt-1 text-sm text-accent-bright">{seat.parkingNotice}</p>}
          <Advisory controls={controls} open={open} />
        </div>
        <TaxiBar controls={controls} binding={binding} diagram={() => open("Diagram")} />
      </div>}
    </div>
  );
}

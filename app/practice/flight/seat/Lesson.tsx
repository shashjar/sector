import { lazy, useState } from "react";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import { Slot, type FlightControls } from "../FlightRoom";
import { useRadioStack } from "../stack/entry";
import { busyLesson, ParkedRadio } from "../ParkedLesson";
import { observeSeated, startSeated, type SeatCommand, type Seated } from "./model";

const Deck = lazy(() => import("../reach/ReachDeck").then(m => ({ default: m.ReachDeck })));
const tab = "min-h-[44px] flex-1 rounded-md border border-transparent text-sm text-text-dim aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-text disabled:opacity-60";

// Keep both views mounted on phones. Moving between them must preserve
// partially written notes, the selected control, the pilot's gaze and time.
function Workspace(controls: FlightControls<Seated, SeatCommand>) {
  const { seat, input } = controls;
  const { stack, editor } = useRadioStack(controls);
  const editing = controls.editing && !editor;
  const [atRadio, chooseRadio] = useState(false);
  const radio = editing || atRadio;
  const latest = seat.captions.at(-1);
  const channel = latest?.channelKHz === services.ground.channelKHz ? "Ground" : "ATIS";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {editor}
      {!editing && <div className="flex shrink-0 items-center gap-1 border-b border-border p-1 lg:hidden" role="group" aria-label="Station">
        <button className={tab} aria-pressed={!radio} onClick={() => chooseRadio(false)}>Cockpit</button>
        <button className={tab} aria-pressed={radio} onClick={() => chooseRadio(true)}>
          Radio{!radio && latest && <span className="ml-2 text-accent-bright">· {channel}</span>}
        </button>
      </div>}
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className={"h-full min-h-0 overflow-y-auto lg:[&_canvas]:h-[clamp(160px,calc(100dvh-11rem),140vw)]" + (radio ? " max-lg:hidden" : "")}>
          <Slot name="Cockpit">
            {seat.picture ? <Deck seat={seat.picture} settings={seat.settings} input={input} stack={stack}
              initialLook={{ eyeM: [-0.06, -0.28, 1.66], yawDeg: 0, downDeg: 26 }} />
              : <p role="status">Panel unavailable. Check the simulated pressure setting.</p>}
          </Slot>
        </div>
        <aside aria-label="Communication" className={"h-full min-h-0 overflow-y-auto border-border bg-bg p-3 lg:border-l" + (radio ? "" : " max-lg:hidden")}>
          <ParkedRadio {...controls} editing={editing} edit={() => { chooseRadio(true); controls.edit(); }} stand={{ brake: seat.settings.controls.parkingBrake }} />
          <p className="mt-4 text-xs text-text-dim">Fictional field · Text calls only · Instructor review pending</p>
        </aside>
      </div>
    </div>
  );
}

export const seatedLesson = {
  title: "Alder Bend",
  briefing: "Work the busy channel from the left seat. Set up the radios, copy ATIS and call Ground. The airplane stays on a fixed stand with taxi disabled. About 8 minutes.",
  start: startSeated,
  observe: observeSeated,
  retryFromEntry: true,
  workspace: Workspace,
  slots: { review: busyLesson.slots.review },
};

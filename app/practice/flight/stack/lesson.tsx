"use client";

import { instrumentLimit } from "@/lib/practice/flight/indications";
import { createSession } from "@/lib/practice/flight/session";
import { heading } from "../../avionics/styles";
import { useRadioStack } from "./entry";
import { Instruments } from "../instruments/Instruments";
import { ReachDeck } from "../reach/ReachDeck";
import type { FlightControls, FlightLesson } from "../FlightRoom";
import { model, observe, type Bench, type Command } from "./bench";

type View = ReturnType<typeof observe>;
type Controls = FlightControls<View, Command>;

function Deck(controls: Controls) {
  const { seat: { seat, settings, reading }, input } = controls;
  const { stack, editor } = useRadioStack(controls, "Mechanical only");
  if (!seat) return <fieldset disabled><Instruments seat={reading} dispatch={() => {}} /></fieldset>;
  return (
    <>
      <ReachDeck seat={seat} settings={settings} input={input} stack={stack} />
      {editor}
    </>
  );
}

type Lesson = FlightLesson<Bench, Command, never, View>;
export const stackLesson: Lesson = {
  title: "Trainer A · Destination weather",
  briefing: "Stationary rehearsal. Set up 124.600 MHz for weather while keeping 122.450 MHz for calls. No station or signal is connected.",
  retryFromEntry: true,
  start: id => createSession(id, model()),
  observe,
  slots: {
    view: Deck,
    panel: ({ seat }) => <p className="text-sm text-text-dim">{instrumentLimit(seat.reading) ??
      "Select Radios to inspect the stack. Switching views leaves all committed selections in place."}</p>,
    radio: () => <p className="text-sm">Keep 122.450 MHz for calls. Set up 124.600 MHz for destination weather.</p>,
    review: ({ history, truncated }) => (
      <section aria-label="Stack history" className="space-y-2 text-sm">
        <h2 className={heading}>After each radio action</h2>
        <p className="text-text-dim">Selected paths only. No broadcasts or transmissions.</p>
        {!!truncated && <p>Earlier events omitted</p>}
        <ol className="divide-y divide-border">
          {history.filter(e => e.kind === "stack").map(e => (
            <li key={e.tick + "-" + e.ordinal} className="flex flex-wrap gap-x-3 py-2">
              <span className="font-mono">{(e.tick / 20).toFixed(2)} s</span>
              <strong>{e.entity}{!e.data?.changed && " · No change"}</strong>
              <span>{e.data?.display}</span>
              <span className="text-text-dim">TX {e.data?.transmit}</span>
              <span className="text-text-dim">RX {e.data?.receive}</span>
            </li>
          ))}
        </ol>
      </section>
    ),
  },
};

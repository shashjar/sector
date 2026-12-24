"use client";

import { useState, type ReactNode } from "react";
import { observePreparation, practiceCruise, reviewPreparation, startPreparation, type Trial } from "@/lib/practice/flight/arrivalPrep";
import type { Mode } from "@/lib/practice/flight/coach";
import { scanPreparation } from "@/lib/practice/flight/workload/scan";
import { initial, type Pace } from "../room/pace";
import { Setup } from "../room/Clock";
import { FlightRoom } from "../FlightRoom";
import { Directory, Workspace } from "./Workspace";
import { Review } from "./Review";

export default function Preparation({ chooser }: { chooser: ReactNode }) {
  const [trial, select] = useState<Trial>("cruise");
  const [mode, setMode] = useState<Mode>("independent");
  const [pace, setPace] = useState<Pace>("live");
  return <FlightRoom lesson={{
    timing: { ...initial, pace }, learning: { mode, scan: scanPreparation },
    title: "Ahead of the arrival",
    briefing: "Fly north from the dam. You have a tentative plan for 27 at Alder Bend. Decide what to prepare, what to defer and when to leave your working channel.",
    chooser: <>
      {chooser}
      <label className="mt-4 flex flex-wrap items-center gap-2 text-sm text-text-dim">Cruise
        <select className="min-h-11 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-text"
          value={trial} onChange={e => select(e.target.value as Trial)}>
          <option value="cruise">First flight</option>
          <option value="revision">Second weather track</option>
          <option value="traffic">Extended traffic watch</option>
          <option value="single">One working receiver</option>
          <option value="overlap">Busy frequency</option>
        </select>
      </label>
      <Setup mode={mode} onMode={setMode} pace={pace} onPace={setPace} />
    </>,
    illustration: <div className="space-y-4 text-sm leading-relaxed">
      <div>
        <p className="font-mono text-xs tracking-wider text-[#a8f4fb]">N734KT · Trainer A · 1800Z</p>
        <p className="mt-1 text-xl text-text">3,000 ft MSL · 87 kt · 357°M</p>
        <p className="text-text-dim">Level over the dam. Calm wind. Power at 50%. You have control.</p>
      </div>
      <Directory />
      <p>Use Radio for calls and Copy for your own notes. Typing pauses the airplane and both receivers. Listen in text for up to 2½ simulated minutes.</p>
      <p className="text-text-dim">The exercise ends with your first transmission on Tower or the time limit. No arrival clearance or approach. Fictional flight with limited controls.</p>
    </div>,
    start: id => startPreparation(id, trial), observe: observePreparation, compare: reviewPreparation,
    reportsConflict: seat => !!seat.stop, retryFromEntry: true, practicePoint: practiceCruise,
    workspace: Workspace, slots: { review: Review },
  }} />;
}

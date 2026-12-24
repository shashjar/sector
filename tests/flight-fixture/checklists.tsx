import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  beforeStart, beginChecklist, changeChecklist, observeChecklist, type Command,
} from "@/lib/practice/flight/checklists";
import { Kneeboard } from "@/app/practice/flight/checklists/Kneeboard";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import {
  cockpitSeat, commandCockpit, startCockpit, stepCockpit, type CockpitState,
} from "@/app/practice/flight/cockpit/model";
import { key } from "@/app/practice/avionics/styles";
import { sample } from "./interior/bench";

// A parked bench. The battery stays off and the mechanical gauge stays at
// the settled cold reading. Stowing the panel removes access to that gauge.
const cold = sample("Cold");
function observations(cockpit: CockpitState, stowed: boolean) {
  const { parkingBrake, avionics } = cockpitSeat(cockpit).controls;
  return { parkingBrake, avionics, rpm: stowed ? null : cold.indications.rpm };
}
function initial() {
  const cockpit = startCockpit("cold");
  return { cockpit, stowed: false, sheet: beginChecklist(beforeStart, observations(cockpit, false)) };
}

function Fixture() {
  const [{ cockpit, stowed, sheet }, update] = useState(initial);
  const seat = useMemo(() => ({ ...cold, controls: cockpitSeat(cockpit).controls }), [cockpit]);
  const sheetAnchor = useRef<HTMLDivElement>(null), panelAnchor = useRef<HTMLDivElement>(null);
  function dispatch(command: Command) {
    update(s => ({ ...s, sheet: changeChecklist(s.sheet, command) }));
  }
  useEffect(() => {
    const interrupt = () => dispatch({ kind: "pause" });
    const visibility = () => { if (document.hidden) interrupt(); };
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  function move(control: "parkingBrake" | "avionics") {
    update(s => {
      const value = !cockpitSeat(s.cockpit).controls[control];
      const next = commandCockpit(s.cockpit, {
        kind: "control", frame: { source: "activation", actions: [{ kind: "set", control, value }] },
      }, 0);
      if (!next) throw new Error("Invalid stationary setting");
      const { state } = stepCockpit(next);
      return { ...s, cockpit: state, sheet: observeChecklist(s.sheet, observations(state, s.stowed)) };
    });
  }
  const { parkingBrake, avionics } = seat.controls;
  return (
    <main className="h-dvh overflow-auto [overflow-wrap:anywhere]">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 text-sm">
        <h1><strong className="text-accent-bright">Simulation</strong> · Alder Bend</h1>
        <span className="hidden text-text-dim lg:block">West ramp · Stationary cockpit</span>
        <button className={key + " lg:hidden"} onClick={() => panelAnchor.current?.focus()}>Cockpit</button>
      </header>
      <div className="mx-auto grid max-w-[96rem] items-start gap-3 p-2 lg:grid-cols-[minmax(0,1fr)_26rem] lg:p-4">
        <div tabIndex={-1} ref={sheetAnchor} className="min-w-0 lg:col-start-2">
          <Kneeboard state={sheet} dispatch={dispatch} />
        </div>
        <div tabIndex={-1} ref={panelAnchor} className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-wrap items-center gap-2">
            <button className={key} aria-label="Parking brake" aria-pressed={parkingBrake} onClick={() => move("parkingBrake")}>
              Parking brake · {parkingBrake ? "Set" : "Released"}
            </button>
            <button className={key} aria-label="Avionics switch" aria-pressed={avionics} onClick={() => move("avionics")}>
              Avionics · {avionics ? "On" : "Off"}
            </button>
            <button className={key + " ml-auto"} onClick={() => update(s => ({
              ...s, stowed: !s.stowed, sheet: observeChecklist(s.sheet, observations(s.cockpit, !s.stowed)),
            }))}>{stowed ? "Show panel" : "Stow panel"}</button>
          </div>
          {stowed ? <p className="p-5 text-center text-sm text-text-dim">Panel stowed. Switch positions remain available.</p> :
            <div className="overflow-hidden rounded-lg border border-border [&_canvas]:h-[clamp(240px,56dvh,560px)]!">
              <Cockpit seat={seat} />
            </div>}
          <button className={key + " w-full lg:hidden"} onClick={() => sheetAnchor.current?.focus()}>Return to kneeboard</button>
        </div>
      </div>
    </main>
  );
}
createRoot(document.getElementById("fixture")!).render(<Fixture />);

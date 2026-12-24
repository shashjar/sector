import { useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { key } from "@/app/practice/avionics/styles";
import { Kneeboard } from "@/app/practice/flight/checklists/Kneeboard";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import { Preflight } from "@/app/practice/flight/preflight/Preflight";
import { beforeStart, beginChecklist, changeChecklist } from "@/lib/practice/flight/checklists";
import { beginPreflight, changePreflight, coldHandoff } from "@/lib/practice/flight/preflight";
import type { Flight } from "@/lib/practice/flight/preflight/lesson";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { calm } from "@/lib/practice/flight/weather/fixtures";
import { sample } from "./interior/bench";

type Study = NonNullable<ReturnType<typeof coldHandoff>>;

// An observation-only cold seat to prove the handoff. No clock, controller,
// start action, or capability to change controls via a checklist judgment.
function Cold({ study }: { study: Study }) {
  const [seat] = useState(() => {
    const skies = prepareWeather({ ...calm, startUtcSec: study.startUtcSec });
    if (!skies.ok) throw new Error(skies.path);
    const seat = sample("Cold");
    return {
      ...seat, tick: study.tick, weather: skies.timeline[0],
      controls: { ...seat.controls, parkingBrake: study.parkingBrake },
    };
  });
  const [sheet, dispatch] = useReducer(changeChecklist, seat, s => beginChecklist(beforeStart, {
    parkingBrake: s.controls.parkingBrake, avionics: s.controls.avionics, rpm: s.indications.rpm,
  }));
  return (
    <div className="h-dvh overflow-auto p-3 [overflow-wrap:anywhere]">
      <h1 className="py-2 text-sm">
        <strong className="text-accent-bright">Simulation</strong> · West ramp · {study.callsign} · Engine off · {study.limitation}
      </h1>
      <p className="mb-4 text-sm">Landing objective · {study.decision.notes.objective}</p>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 overflow-hidden rounded-lg border border-border [&_canvas]:h-[clamp(240px,56dvh,560px)]!">
          <Cockpit seat={seat} />
        </div>
        <Kneeboard state={sheet} dispatch={dispatch} />
      </div>
    </div>
  );
}

function FlightStudy({ flight }: { flight: Flight }) {
  const [state, dispatch] = useReducer(changePreflight, flight, beginPreflight);
  const [study, open] = useState<Study>();
  return study ? <Cold study={study} /> : <Preflight state={state} dispatch={dispatch} onCold={open} />;
}

function Fixture() {
  const [flight, choose] = useState<Flight>();
  return (
    <main>
      {flight ? <FlightStudy flight={flight} /> : (
        <div className="flex flex-wrap gap-3 p-3">
          {(["A", "B"] as const).map(f => (
            <button key={f} type="button" className={key} onClick={() => choose(f)}>Flight {f}</button>
          ))}
        </div>
      )}
    </main>
  );
}

const viewport = document.createElement("meta");
viewport.name = "viewport";
viewport.content = "width=device-width,initial-scale=1";
document.head.append(viewport);
createRoot(document.getElementById("fixture")!).render(<Fixture />);

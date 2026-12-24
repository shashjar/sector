import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { OutboundSeat, Stage } from "@/lib/practice/flight/outboundPhase";
import type { Exit, HomeCommand, HomeSeat } from "@/lib/practice/flight/homePhase";
import type { InboundSeat } from "@/lib/practice/flight/inboundPhase";
import { AfterLanding, Brake, SurfaceChart, phaseTitle } from "../Finish";
import { ArrivalStrip, StandbyPriority } from "../Inbound";
import { SharedDeck, type Layout } from "./SharedDeck";
import { clock, type FlightControls } from "../FlightRoom";
import { Card, Route } from "./Book";
import { Handling, mode } from "./Handling";
import { channelState, facility, lastCall, Radio } from "./Radio";

export type Controls = FlightControls<OutboundSeat, HomeCommand> & (
  | { stage: Stage; canReturn: boolean; departure?: "pattern" | "home" }
  | { stage: "inbound"; seat: InboundSeat; planned: Exit | null; circuit?: boolean }
);
export type HomeControls = FlightControls<HomeSeat, HomeCommand> & { stage: "home"; planned: Exit };
export type Station = Controls | HomeControls;
const titles: Record<Stage, string> = {
  hold: "Bravo", entry: "Runway entry", aligned: "Aligned on 27", rolling: "Rolling", rejecting: "Rejecting",
  climbing: "In flight", cruise: "In flight", exercise: "Climb exercise", return: "Return planned", stopped: "Stopped",
};

function Receiver({ controls, radio }: { controls: Station; radio: () => void }) {
  const { stage, seat, review, tick } = controls;
  const latest = lastCall(controls);
  const { station } = channelState(controls);
  const end = controls.stage === "home" && controls.seat.home.end;
  const finalAction = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    // The completed checklist has just unmounted. Keep keyboard navigation
    // at its next action without moving focus away from another station.
    if (end === "secured" && document.activeElement === document.body) finalAction.current?.focus();
  }, [end]);
  const goingAround = controls.stage === "inbound" && controls.seat.arrival.goingAround;
  const recent = latest && tick - latest.tick < 20 * 20;
  const landing = !seat.limitation && controls.stage === "inbound" && controls.seat.arrival.landed;
  return <div className="flex flex-wrap items-center justify-between gap-x-2 px-2 text-sm">
    {end === "secured" ? <>
      <span role="status" className="text-[#a8f4fb]">West ramp · Airplane secured</span>
      <button ref={finalAction} onClick={review} className="min-h-11 px-2 underline">Review flight</button>
    </> : landing ? <>
      <span role="status" className="text-[#a8f4fb]">Touchdown · Review before rollout</span>
      <button onClick={review} className="min-h-11 px-2 underline">Review</button>
    </> : seat.limitation ? <>
      <p role="alert" className="flex-1 basis-44 py-1 text-accent-bright">{seat.limitation}</p>
      <button onClick={review} className="min-h-11 px-2 underline">Review</button>
    </> : <>
      {goingAround ? <span className="text-xs font-medium text-[#ffda99]" role="status">
        Go-around · New landing clearance needed
      </span> : <span className="font-mono text-xs text-text-dim">
        {stage === "home" ? phaseTitle[controls.seat.home.phase] : stage === "inbound" ? "Arrival" : titles[stage]}
      </span>}
      <button className="min-h-11 min-w-0 flex-1 basis-36 py-1 text-left" onClick={radio}>
        <span role="log" aria-label={stage === "home" ? "Latest taxi channel receipt" : "Latest Tower channel receipt"}>
          {latest && recent ? <span key={latest.tick + "/" + latest.channelKHz}>
            <span className="mr-2 font-mono text-xs text-[#acf2ff]">
              Heard {clock(latest.tick)}{stage === "home" && " · " + facility(latest.channelKHz)}
            </span>
            {[latest.notice, latest.text].filter(Boolean).join(" · ")}
          </span> : <span className="text-[#acf2ff]">{station} · Open Radio</span>}
        </span>
      </button>
      {seat.notice && <span className="py-1 text-accent-bright" role="status">{seat.notice}</span>}
    </>}
  </div>;
}

type Local = Station & { voice?: (cockpit: boolean) => ReactNode; departureCard?: ReactNode };

export function localLayout(controls: Local): Layout {
  const { seat } = controls;
  return {
    controls,
    priority: controls.stage === "inbound" ? <StandbyPriority controls={controls} />
      : controls.stage === "home" ? <Brake {...controls} /> : null,
    assistance: controls.stage === "home" ? undefined
      : controls.stage === "inbound" && controls.seat.arrival.guide !== "off" ? "leg"
      : seat.turning ? "turn" : seat.leveling ? "level" : undefined,
    handling: controls.stage === "home" ? controls.seat.endChecks ? "shutdown" : "surface"
      : controls.stage === "inbound" ? "approach" : mode(controls),
    voice: controls.voice,
    radio: (stack, editing) => <Radio controls={{ ...controls, editing }} stack={stack} />,
    chart: controls.stage === "home" ? <SurfaceChart controls={controls} /> : <Route controls={controls} />,
    card: editing => <Card controls={{ ...controls, editing }} departureCard={controls.departureCard} />,
    receiver: radio => <Receiver controls={controls} radio={radio} />,
    strip: (binding, open) => <>
      {controls.stage === "inbound" && !seat.limitation && !controls.seat.arrival.landed &&
        <ArrivalStrip controls={controls} />}
      {controls.stage === "home" ? <AfterLanding controls={controls} open={open} />
        : !(controls.stage === "inbound" && controls.seat.arrival.landed) &&
        <Handling controls={controls} binding={binding} />}
    </>,
  };
}

export function FlightDeck(controls: Local) {
  return <SharedDeck {...localLayout(controls)} />;
}

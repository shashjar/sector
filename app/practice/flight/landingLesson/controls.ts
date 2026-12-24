import { useMemo } from "react";
import type { CrossCommand } from "@/lib/practice/flight/crossCountry";
import type { HomeCommand } from "@/lib/practice/flight/homePhase";
import type { Command, Decision, Operation } from "@/lib/practice/flight/landingLesson/types";
import type { Seat } from "@/lib/practice/flight/landingLesson/view";
import type { RampCommand } from "@/lib/practice/flight/rampPhase";
import type { FlightControls, PilotInput } from "../room/types";

export type Controls = FlightControls<Seat, Command>;
type Adapt<C> = (c: C) => Operation | null;
const route: Adapt<CrossCommand> = command => ({ station: "route", command });
const circuit: Adapt<HomeCommand> = command => ({ station: "circuit", command });
const taxi: Adapt<RampCommand> = command => ({ station: "taxi", command });

// SharedDeck accepts all the controls of an arrival and taxi-in. The
// departure station is deliberately narrower, even on the second visit.
const depart: Adapt<HomeCommand> = command => {
  switch (command.kind) {
    case "inbound": case "descent": case "identify": case "positionHelp": case "guide":
    case "goAround": case "observe": case "finish": case "taxiBrief": case "surface":
    case "shutdown": return null;
    default: return { station: "depart", command };
  }
};

// Keep the input lease stable through instrument updates. A release from
// an earlier grip carries its original station and activation tick.
function useStation<C>(controls: Controls, adapt: Adapt<C>): FlightControls<Seat, C> {
  const { input, steps, send, seat: { entered } } = controls;
  const map = useMemo(() => (c: C) => {
    const op = adapt(c);
    return op && { entered, ...op };
  }, [adapt, entered]);
  const binding = useMemo<PilotInput<C> | null>(() => input && {
    ...input, enqueue(command) {
      const c = map(command);
      return !!c && input.enqueue(c);
    },
  }, [input, map]);
  return {
    ...controls, input: binding,
    steps: steps && {
      ticks: steps.ticks,
      hold(command, off) {
        const c = map(command), release = map(off);
        return !!c && !!release && steps.hold(c, release);
      },
    },
    send(command, timing) {
      const c = map(command);
      return !!c && send(c, timing);
    },
  };
}

export function useStations(controls: Controls) {
  return {
    route: useStation(controls, route),
    circuit: useStation(controls, circuit),
    taxi: useStation(controls, taxi),
    depart: useStation(controls, depart),
  };
}

export type Decide = (action: Decision, timing?: "step") => boolean;
export const decisions = ({ send, seat: { entered } }: Controls): Decide => (command, timing) =>
  send({ entered, station: "lesson", command }, timing);

import { observeCrossCountry, reviewCrossCountry, type CrossView } from "../crossCountry";
import type { Alder } from "../crossCountry/arrival";
import { compare as compareParking, view as parkingSeat } from "../homePhase/view";
import { compare as compareArrival, view as arrivalSeat } from "../inboundPhase/view";
import { observeAgain, returnService, reviewAgain } from "./air";
import { canConfigure, stand } from "./checks";
import { compareFocus } from "./focus";
import { observeTurnaround, readyAtBravo, reviewTurnaround } from "./ground";
import type { Plan, Stage, World } from "./types";

function circuit({ previous: { inbound }, planned, home }: Alder) {
  return home ? { stage: "home" as const, seat: parkingSeat(home, inbound), planned: home.planned }
    : { stage: "inbound" as const, seat: arrivalSeat(inbound), planned };
}

type Station =
  | { kind: "route"; view: CrossView; homeward: boolean; service: ReturnType<typeof returnService> }
  | { kind: "circuit"; view: ReturnType<typeof circuit> }
  | { kind: "taxi"; view: ReturnType<typeof observeTurnaround>; ready: boolean; plan: Plan }
  | { kind: "depart"; view: ReturnType<typeof observeAgain>; plan: Plan };

function station(s: Stage): Station {
  switch (s.kind) {
    case "route": {
      const { active } = s.world;
      const service = active.stage === "transit" ? returnService(active.flight) : null;
      return { kind: s.kind, view: observeCrossCountry(s.world), homeward: s.homeward, service };
    }
    case "circuit": return { kind: s.kind, view: circuit(s.world) };
    case "taxi": return { kind: s.kind, view: observeTurnaround(s.world), ready: readyAtBravo(s.world), plan: s.plan };
    case "depart": return { kind: s.kind, view: observeAgain(s.world), plan: s.plan };
  }
}

export function observeLesson(w: World) {
  const { active, entered, notice, checks, objective } = w;
  const earlier = w.history.at(-1)?.stage;
  return {
    entered, notice, checks, objective, station: station(active),
    plan: "plan" in active ? active.plan : earlier?.kind === "depart" ? earlier.plan : null,
    atStand: !!stand(active), canConfigure: canConfigure(w),
  };
}

export type Seat = ReturnType<typeof observeLesson>;

// Only stopped review gets actual paths and measurements. A West stop
// qualifies as a turnaround solely through a committed following taxi.
function record(s: Stage, next?: { taxiAt: number }) {
  switch (s.kind) {
    case "route": return {
      kind: s.kind, seat: observeCrossCountry(s.world), homeward: s.homeward,
      record: reviewCrossCountry(s.world, next),
    };
    case "circuit": {
      const { previous, choices, omittedChoices, home } = s.world;
      return {
        kind: s.kind, seat: circuit(s.world).seat, arrival: compareArrival(previous.inbound),
        home: home && compareParking(home, choices, omittedChoices, next),
      };
    }
    case "taxi": return { kind: s.kind, plan: s.plan, record: reviewTurnaround(s.world) };
    case "depart": return { kind: s.kind, seat: observeAgain(s.world).seat, record: reviewAgain(s.world) };
  }
}

export function reviewLesson({ history, active, checks, focus, objective }: World) {
  const stages = history.map(({ stage, through }, i) => {
    const after = history[i + 1]?.stage ?? active;
    return record(stage, after.kind === "taxi" ? { taxiAt: through + 1 } : undefined);
  });
  const last = record(active);
  return { checks, objective, comparison: compareFocus(focus), stages, last };
}

export type Review = ReturnType<typeof reviewLesson>;

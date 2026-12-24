import type { Airtime, Caption } from "../../airtime";
import type { RadioRecord } from "../../homePhase/types";
import type { Guide } from "../../inboundPhase/types";
import type { Mode } from "../../inboundPhase/guide";
import type { Checkpoint, OutboundSeat } from "../../outboundPhase";
import type { Plane } from "../../outboundPhase/aircraft";
import type { endChecks } from "../../parking/shutdown";
import type { Weather } from "../../weather";

export type CopperEntry = Readonly<{
  plane: Plane;
  air: Airtime;
  busy: readonly number[];
  captions: readonly Caption[];
  submitted: OutboundSeat["ground"]["journal"];
  notes: OutboundSeat["notes"];
  // Copper-only pages. A linked report ID is its complete receipt tick.
  copies?: OutboundSeat["ground"]["copies"];
  issue: Weather;
  heardAt: number | null;
  turn: { sequence: number };
}>;

export type Phase = "arrival" | "rollout" | "exit" | "clear" | "taxi" | "shutdown" | "braking";
export type Ending = "secured" | "go-around" | "stopped" | "unsupported";
export type CopperSeat = OutboundSeat & Readonly<{
  copper: {
    phase: Phase;
    end: Ending | null;
    // The shared guide's "quarry" command means Mill here. It is an
    // optional control input, never a report, radio reply or authority.
    guide: Mode;
    // The decision persists if the pilot takes over the climb.
    goingAround: boolean;
    armed: boolean;
    availableGuide: readonly Guide[];
    identified: "27" | "09" | "unsure" | null;
    exitSelected: boolean;
  };
  endChecks: ReturnType<typeof endChecks>;
}>;
export type CopperView = Readonly<{ stage: "copper"; seat: CopperSeat }>;

// Stopped review only. Observe a pilot's attempt separately from evidence
// of reception, movement and actual geometry.
export type CopperReview = Readonly<{
  beganAt: number;
  end: Ending | null;
  assisted: boolean;
  events: readonly Checkpoint[];
  calls: readonly RadioRecord[];
  copies: OutboundSeat["ground"]["copies"];
  receivedAt: number | null;
  millAt: number | null;
  entryAt: number | null;
  landingAt: number | null;
  touchdown: { tick: number; fraction: number; xM: number; yM: number; speedMps: number; sinkMps: number } | null;
  clearedAt: number | null;
  stoppedAt: number | null;
  taxiAt: number | null;
  parkedAt: number | null;
  endChecks: ReturnType<typeof endChecks>;
  unresolved: readonly string[];
}>;

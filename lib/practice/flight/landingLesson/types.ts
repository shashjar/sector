import type { CrossCommand, World as Route } from "../crossCountry";
import type { Alder } from "../crossCountry/arrival";
import type { HomeCommand, HomeEvent } from "../homePhase";
import type { OutboundCommand } from "../outboundPhase";
import type { RampCommand } from "../rampPhase";
import type { Model } from "../session";
import type { DepartureRun } from "./air";
import type { Interruption } from "./checks";
import type { Focus, Objective } from "./focus";
import type { Bravo, Repetition } from "./ground";

export type Setup = Readonly<{ objective: Objective; brief: string; interrupt: boolean }>;
export type Plan = Readonly<{ route: Repetition; reason: string; next: string }>;
export type Stage =
  | { kind: "route"; world: Route; homeward: boolean }
  | { kind: "circuit"; world: Alder }
  | { kind: "taxi"; world: Bravo; plan: Plan }
  | { kind: "depart"; world: DepartureRun; plan: Plan };

// Initial flight, up to two fresh departures and one local circuit.
// Keep exactly one active reducer. The immutable earlier stops retain
// their own clocks, controls, radio receipts and issue identities.
export type World = Readonly<{
  entered: number;
  inputAt: number | null;
  active: Stage;
  history: readonly { stage: Stage; through: number }[];
  objective: Objective;
  focus: Focus;
  checks: Interruption;
  notice: string | null;
}>;

export type Decision =
  | { kind: "continueFromWest"; plan: Plan }
  | { kind: "callTower" | "joinPattern" | "beginHomeward" }
  | { kind: "interrupt"; enabled: boolean };

export type Operation =
  | { station: "lesson"; command: Decision }
  | { station: "route"; command: CrossCommand }
  | { station: "circuit"; command: HomeCommand }
  | { station: "taxi"; command: RampCommand }
  | { station: "depart"; command: OutboundCommand };

// A stale control on the first taxi must not address the same station
// after a second landing. The activation tick survives a pause or retry.
export type Command = Operation & { entered: number };
export type Exercise = Model<World, Command, HomeEvent>;
export type Change = ReturnType<Exercise["change"]>;

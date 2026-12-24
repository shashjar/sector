import type { Attempt } from "../../taxi";
import type { Attempt as Checklist, Command as ChecklistCommand } from "../checklists";
import type { CockpitCommand, CockpitSeat } from "../cockpit";
import type { Movement } from "../ground-route";
import type { Trial } from "../ground-route/drill";
import type { InstrumentCommand, InstrumentSeat } from "../indications";
import type { SeatSnapshot } from "../interior/seat";
import type { ParkedCommand, ParkedEvent, ParkedSeat } from "../parkedLesson";
import type { coldHandoff, Preflight } from "../preflight";
import type { Decision, reviewRunup, RunupSeat } from "../runup";
import type { Command as RunupCommand } from "../runup/bench";
import type { SurfaceState } from "../surface";
import type { Brief, Revision } from "./brief";

export type { Trial, Brief, Revision };
export type RampEntry = Readonly<
  | { kind: "cold"; trial: Trial; preflight?: Preflight }
  | { kind: "ready"; trial: Trial }
>;

export type RampEvent = ParkedEvent | "G2" | "charlieStop";
export type RampCommand = CockpitCommand | ParkedCommand
  | { kind: "instrument"; action: InstrumentCommand }
  | { kind: "readyStudy" | "wait" | "beginRunup" }
  | { kind: "turn"; active: boolean }
  | { kind: "checklist"; action: ChecklistCommand; draft?: Extract<ChecklistCommand, { kind: "edit" }> }
  | { kind: "sketch"; turn: ParkedSeat["ground"]["turn"]; attempt: Attempt }
  | { kind: "runup"; action: RunupCommand }
  | { kind: "decision"; decision: Decision };

export type RampSeat = ParkedSeat & Readonly<{
  settings: CockpitSeat;
  picture: SeatSnapshot | null;
  reading: InstrumentSeat;
  surface: SurfaceState;
  phase: "cold" | "ramp" | "taxi" | "runup" | "hold" | "suspended";
  starter: "idle" | "cranking" | "interrupted" | "withheld";
  checklist: Checklist | null;
  preflight: ReturnType<typeof coldHandoff>;
  // Last completely heard instruction. Never an authorization indicator.
  cue: Readonly<{ revision: Revision; words: string; tick: number }> | null;
  briefs: readonly Brief[];
  events: readonly (Pick<Movement, "tick" | "kind" | "place"> & Pick<SurfaceState, "eastM" | "northM" | "speedMps">)[];
  omittedEvents: number;
  hold: "west" | "b" | "c" | null;
  runup: RunupSeat | null;
  runupReview: ReturnType<typeof reviewRunup> | null;
  canRunup: boolean;
  turning: boolean;
  canTurn: boolean;
  waiting: boolean;
  canWait: boolean;
  parkingNotice: string | null;
  limitation: string | null;
}>;

import type { GroundWorld } from "../ground";
import type {
  Checkpoint, OutboundCommand, OutboundEvent, OutboundReview, OutboundSeat, OutboundView, TowerRecord,
} from "../outboundPhase";
import type { Leg } from "../pattern/geometry";
import type { Scan } from "../trafficView";

export type ArrivalTrial = "normal" | "amended" | "occupied";
export type Guide = "off" | "quarry" | "join" | "downwind" | "base" | "final" | "flare" | "crosswind";
export type Runway = "27" | "09" | "18" | "36";
export type InboundEvent = OutboundEvent;
export type InboundCommand = OutboundCommand
  | { kind: "inbound"; trial: ArrivalTrial }
  | { kind: "descent"; text: string }
  | { kind: "identify"; runway: Runway | null }
  | { kind: "positionHelp"; enabled: boolean }
  | { kind: "guide"; leg: Guide }
  | { kind: "goAround" }
  // Host measurement, never a substitute for the pilot's report.
  | { kind: "observe"; scan: Scan | null };

type Note = Readonly<{ tick: number; text: string }>;
export type AuthorityRecord = Readonly<{
  tick: number;
  circuit: number;
  state: "open" | "issued" | "heard" | "acknowledged" | "disputed" | "withdrawn" | "used" | "unresolved";
}>;
export type TrafficReport = Readonly<{
  tick: number;
  finished: number;
  circuit: number;
  claim: "seen" | "unseen";
  visibleFrom: number | null;
  lostAt: number | null;
  supported: boolean;
}>;
export type InboundSeat = OutboundSeat & Readonly<{
  arrival: {
    beganAt: number;
    circuit: number;
    leg: Leg; // Measured track. Neither an assignment nor a traffic report.
    guide: Guide | "climb";
    armed: boolean;
    availableGuide: readonly Guide[];
    positionHelp: "off" | "quarry" | "midfield" | "abeam" | "between";
    descent: Note | null;
    descentFull: boolean;
    identified: Runway | null;
    unsure: boolean;
    goingAround: boolean;
    landed: boolean;
  };
}>;

export type InboundView =
  | (OutboundView & { canReturn: boolean })
  | { stage: "inbound"; supplied: boolean; seat: InboundSeat };

// Available only in stopped review. Radio lines contain original pilot
// submissions and received words, never missing fragments of another call.
export type ArrivalReview = Readonly<{
  beganAt: number;
  trial: ArrivalTrial;
  assisted: boolean;
  plans: readonly Note[];
  identifications: readonly { tick: number; circuit: number; runway: Runway | null }[];
  calls: readonly TowerRecord[];
  events: readonly Checkpoint[];
  copies: GroundWorld["copies"];
  information: {
    firstHeard: number | null;
    firstCopy: number | null;
    changed: number | null;
    currentHeard: number | null;
    currentCopy: number | null;
    contact: number | null;
    acknowledged: string | null;
  };
  circuits: number;
  permissions: readonly AuthorityRecord[];
  trafficReports: readonly TrafficReport[];
  touchdown: null | { tick: number; fraction: number; sinkMps: number; speedMps: number; reason: string | null };
  unresolved: readonly string[];
}>;
export type InboundReview = OutboundReview & { arrival: ArrivalReview | null };

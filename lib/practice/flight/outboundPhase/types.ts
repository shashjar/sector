// Fictional Alder Bend. Pilot actions are distinct from controller events,
// measured positions and receipt data. The host owns pause and draft editing.
import type { RampCommand, RampEvent, RampSeat } from "../rampPhase";
import type { Targets } from "../trafficView";

export type DepartureTrial = "normal" | "cancel" | "power";
export type Stage = "hold" | "entry" | "aligned" | "rolling" | "rejecting"
  | "climbing" | "cruise" | "exercise" | "return" | "stopped";
export type Landmark = "bridge" | "dam";
export type Address = "own" | "other" | "unsure";

export type OutboundCommand = RampCommand
  | { kind: "continue"; trial: DepartureTrial }
  | { kind: "address"; tick: number; answer: Address } // An audible Tower-channel caption.
  | { kind: "reject" }
  | { kind: "wingsLevel" }
  | { kind: "mark"; landmark: Landmark; seen: boolean }
  | { kind: "climbBrief"; text: string; shelfFt: number | null }
  | { kind: "beginClimb" | "level" | "skip" }
  | { kind: "return"; text: string };

export type OutboundEvent = RampEvent;
type At = Readonly<{ tick: number }>;
export type Notebook = Readonly<{
  addresses: readonly (At & { answer: Address })[];
  marks: readonly (At & { landmark: Landmark; seen: boolean })[];
  climbBrief: At & { text: string; shelfFt: number | null } | null;
  began: number | null;
  level: number | null;
  skipped: number | null;
  plan: At & { text: string } | null;
}>;

// ground is retained for CallEditor and AtisCopy. It holds the fresh turn,
// pilot submissions, original Ground words and actual ATIS notes. Use
// captions for all received Tower and neighbor words, including partials.
export type OutboundSeat = Pick<RampSeat, "settings" | "reading" | "picture" | "com" | "ground"
  | "captions" | "notes" | "playback" | "busy" | "interrupted" | "canTurn" | "turning"> & Readonly<{
  targets: Targets; // For the seat renderer only, never a traffic list.
  surface: RampSeat["surface"] | null;
  motion: "taxi" | "runway" | "air"; // Control mode of the last measured sample, even when suspended.
  beganAt: number;
  rollAt: number | null;
  releaseAt: number | null;
  inFlight: boolean; // Positive climb handed to the airborne controls.
  leveling: boolean;
  notebook: Notebook;
  notice: string | null;
  limitation: string | null;
}>;

export type OutboundView = Readonly<{ supplied: boolean }> & (
  | { stage: "ramp"; seat: RampSeat; canContinue: boolean }
  | { stage: Stage; seat: OutboundSeat }
);

// Detached comparison only. A revision records controller intent. The
// caption column always contains the actual received fragments, if any.
export type Checkpoint = Readonly<{
  tick: number;
  eastM: number;
  northM: number;
  altitudeFtMsl: number;
  indicatedFtMsl: number | null;
  airspeedKt: number | null;
  headingMagDeg: number | null;
  fuelL: number;
  channelKHz: number | null;
  detail: string;
}>;
export type TowerRecord = Readonly<{
  tick: number;
  channelKHz: number;
  speaker: "You" | "Tower" | "Traffic";
  revision: string | null;
  text: string | null;
  finished: number | null;
  status: "pending" | "received" | "blocked" | "missed" | "partial" | "discarded";
  addressedTo: Address | null;
}>;
export type LandmarkReview = Readonly<{
  landmark: Landmark;
  closestTick: number;
  distanceM: number;
  withinTick: number | null;
}>;
export type OutboundReview = Readonly<{
  supplied: boolean;
  ground: RampSeat;
  trial: DepartureTrial | null;
  tower: readonly TowerRecord[];
  events: readonly Checkpoint[];
  landmarks: readonly LandmarkReview[];
  unresolved: readonly string[];
}>;

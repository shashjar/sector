import type { ClearanceLedger } from "../clearances";
import type { InboundCommand, InboundEvent, InboundReview, InboundView } from "../inboundPhase";
import type { OutboundSeat, TowerRecord } from "../outboundPhase";
import type { Exit } from "../parking/motion";
import type { endChecks, shutdownChecks, ShutdownAction, Switch } from "../parking/shutdown";
import type { SurfaceState } from "../surface";
import type { TrainerSystems } from "../systems";

export type { Exit, Switch };
export type HomeEvent = InboundEvent;
export type HomeCommand = InboundCommand
  | { kind: "finish"; exit: Exit | null }
  | { kind: "taxiBrief"; exit: Exit; via: "F" | "A" }
  | { kind: "surface"; action: "brake" | "taxi" | "park" }
  | { kind: "shutdown"; action: Exclude<ShutdownAction, { kind: "settle" }> };

export type Phase = "rollout" | "exit" | "stopped" | "taxi" | "foxtrot" | "parking" | "shutdown" | "braking";
export type Ending = "secured" | "stopped-early" | "unresolved" | "unsupported";
export type Brief = Readonly<{ tick: number; exit: Exit; via: "F" | "A" }>;
export type Contact = Readonly<{
  tick: number; fraction: number; eastM: number; speedMps: number; sinkMps: number;
}>;
type Checks = ReturnType<typeof shutdownChecks>;
type Settings = Readonly<{
  positions: Record<Switch, string>;
  checks: Checks;
  flapsDeg: number;
}>;
type Progress = Readonly<{
  beganAt: number;
  phase: Phase;
  contact: Contact;
  exit: Exit | null; // confirmed, stopped and clear
  passedDelta: boolean;
  cleared27: number | null; // actual tail clearance, before coming to rest
}>;

export type HomeSeat = OutboundSeat & Readonly<{
  surface: SurfaceState;
  endChecks: ReturnType<typeof endChecks>;
  home: Pick<Progress, "beganAt" | "phase" | "passedDelta"> & {
    end: Ending | null;
    brief: Brief | null;
  };
}>;
export type HomeView =
  | (InboundView & { planned: Exit | null })
  | { stage: "home"; supplied: boolean; planned: Exit; seat: HomeSeat };

export type Milestone = Readonly<{
  tick: number; detail: string; surface: SurfaceState; fuelL: number; distanceM: number;
}>;
export type ExitChoice = Readonly<{ tick: number; exit: Exit | null; accepted: boolean }>;
export type RadioRecord = Omit<TowerRecord, "speaker"> & { speaker: "You" | "Ground" | "Tower" | "Traffic" };

// Detached comparison only. No unreceived fragments, scores or answer key.
export type FinishReview = Progress & Settings & Readonly<{
  end: Ending | "continued";
  tick: number;
  assisted: true;
  planned: Exit;
  choices: readonly ExitChoice[];
  omittedChoices: number;
  briefs: readonly Brief[];
  calls: readonly RadioRecord[];
  events: readonly Milestone[];
  entered18: number | null;
  cleared18: number | null;
  distanceM: number;
  surface: SurfaceState;
  fuelL: number;
  engine: TrainerSystems["engine"]["kind"];
  route: Readonly<{ issued: number | null; heard: number | null; readback: number | null; held: number | null }>;
  authorized: readonly Pick<ClearanceLedger[number], "delivery" | "acknowledged" | "next" | "retiredBy">[];
  unresolved: readonly string[];
}>;
export type HomeReview = InboundReview & { home: FinishReview | null };

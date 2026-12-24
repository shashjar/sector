import type { ComponentType, ReactNode } from "react";
import type { Guidance, Lesson, Record as LearningRecord } from "@/lib/practice/flight/learning";
import type { Settings } from "./pace";
import type { Attempt as PriorDecision, RetryOffer, RetryPoint, createRetries } from "@/lib/practice/flight/retry";
import type { Adapters } from "@/lib/practice/flight/session/adapters";
import type { JournalEntry, Session } from "@/lib/practice/flight/session";

type Snapshot<S> = Readonly<{ seat: S; tick: number; attemptNumber: number; suppliedThrough?: number; from?: RetryPoint }>;
type Observation<S> = Snapshot<S> & Readonly<{ signal: AbortSignal }>;
// One span of continuous, synchronous pilot input. A radio turn may end
// during a hold. Pausing or replacing the seat always ends this binding.
export type PilotInput<C> = Readonly<{
  signal: AbortSignal;
  enqueue: (command: C) => boolean;
  pause: () => void;
}>;
export type FlightControls<S, C> = Observation<S> & Readonly<{
  running: boolean;
  input: PilotInput<C> | null;
  /** Present for the deliberate clock only. A spring control applies
   * for the chosen number of ticks plus a distinct release sample.
   * The ordinary input binding is still null during a true pause. */
  steps?: Readonly<{
    ticks: number;
    hold: (command: C, release: C) => boolean;
  }>;
  editing: boolean;
  submitting: boolean;
  edit: () => void;
  cancel: () => void;
  resume: () => void;
  /** A deliberate step commits one action from pause and stays paused. */
  send: (command: C, timing?: "step") => boolean;
  review: () => void;
  retry?: () => void;
}>;
type Comparison<R> = Readonly<{ comparison?: R; learning?: LearningRecord }>;
export type FlightReview<S, R = unknown> = Observation<S> & Comparison<R> & Readonly<{
  explain?: (text: string) => void;
  /** Origin of reused evidence, which may predate the immediately prior trial. */
  restored?: Readonly<{ attemptNumber: number; tick: number }>;
  history: readonly JournalEntry[];
  truncated: number;
  previous: readonly (Snapshot<S> & Comparison<R>)[];
  decisions?: readonly PriorDecision<S>[];
}>;
export const stations = ["view", "panel", "radio", "coach", "voice"] as const;
type Station = (typeof stations)[number];

// A client entry registers its local model and lazy adapters here. No lookup
// by URL. The controller's world and future events never reach a pilot slot.
export type FlightLesson<W, C, D, S, R = unknown> = Readonly<{
  /** Only an opt-in lesson may expose alternative pacing. */
  timing?: Settings;
  learning?: Lesson<S>;
  title: string;
  briefing: string;
  start: (id: string) => Session<W, C, D>;
  /** Optional replay of a supplied prefix, in bounded chunks before entry. */
  replay?: { label: string; prepare: (id: string) => Generator<void, Session<W, C, D>> };
  observe: (world: W) => S;
  /** Disabled unless the lesson supplies a read-only adapter. */
  adapters?: Adapters<W>;
  /** Optional current-view observation. At most one sample per rendered
   * frame, never carried over to a later tick or substituted for input. */
  measure?: (view: S) => C | null;
  /** Optional detached evidence. Only evaluated on stop or for a retired
   * attempt. Never spread the controller world into active pilot props. */
  compare?: (world: W) => R;
  retryFromEntry?: boolean;
  decision?: (session: Session<W, C, D>) => ReturnType<typeof createRetries<W, C, D, S>>;
  /** First eligible committed sample at a named point. Never supplied by the view. */
  practicePoint?: (world: W) => string | null;
  chooser?: ReactNode;
  /** Erase drafts held by the lesson outside the room on pagehide. */
  forgetBriefing?: () => void;
  /** Optional preflight may enter the same room with a confirmed initial study. */
  prepare?: (enter: (factory: (id: string) => Session<W, C, D>) => void) => ReactNode;
  illustration?: ReactNode;
  instruments?: ComponentType<{ seat: S }>;
  /** Full-width active seat. Keeps the common clock, pause, exit and review. */
  workspace?: ComponentType<FlightControls<S, C>>;
  /** One immediate pilot action, even when a radio draft is open. */
  priority?: ComponentType<FlightControls<S, C>>;
  /** The seated view already shows a specific alert and a path to review. */
  reportsConflict?: (seat: S) => boolean;
  slots: Partial<Record<Station, ComponentType<FlightControls<S, C>>>> & { review?: ComponentType<FlightReview<S, R>> };
}>;

export type TimeControls = Readonly<{
  settings: Settings;
  remaining: number;
  configure: (settings: Settings) => void;
  advance: (single?: boolean) => void;
  stop: () => void;
}>;

type RequiredSurface = "Cockpit" | "Radio";
export type Attempt<S, C, R> = {
  failed?: RequiredSurface;
  timing?: TimeControls;
  guidance?: Guidance;
  original?: { tick: number; attempt: number; returnTo: () => void };
  fail: (surface: RequiredSurface) => void;
  run: string;
  controls: FlightControls<S, C>;
  reason: Session<unknown>["reason"];
  review: FlightReview<S, R> | null;
  choice?: { offer: RetryOffer; onRetry: (offer: RetryOffer) => void };
  practice?: { label: string; tick: number; retry: () => void };
  pause: () => void;
};

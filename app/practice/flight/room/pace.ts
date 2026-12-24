import {
  frame, maxFrameMs, pause, stepMs, submit, type Sample, type Session,
} from "@/lib/practice/flight/session";

import type { Pace } from "@/lib/practice/flight/learning";
export type { Pace } from "@/lib/practice/flight/learning";
export type Settings = Readonly<{ pace: Pace; advance: number; hold: number }>;
export const initial: Settings = { pace: "live", advance: 100, hold: 20 };
export const maxAdvance = 60_000 / stepMs;
export const maxHold = 20_000 / stepMs;

export function valid(settings: Settings) {
  return ["live", "half", "steps"].includes(settings.pace)
    && Number.isInteger(settings.advance) && settings.advance >= 1 && settings.advance <= maxAdvance
    && Number.isInteger(settings.hold) && settings.hold >= 1 && settings.hold <= maxHold;
}

// Keep the lag limit in real time. Scaling time first would hide a stall.
// Rebase only on deliberate resume. The session keeps fractional tick time.
export function wallClock(start: number, pace: Pace) {
  let previous = Math.round(start * 1000);
  return (now: number) => {
    const wall = Math.round(now * 1000);
    if (!Number.isSafeInteger(wall) || wall < previous || wall - previous > maxFrameMs * 1000) return NaN;
    previous = wall;
    return pace === "half" ? start + (wall / 1000 - start) / 2 : wall / 1000;
  };
}

export type Movement<C> = Readonly<{ left: number; release?: { command: C } }>;

// One deliberate action may include a timed spring control. Another pilot
// action preempts it. Release first, before the new command on the same
// sample. A real pause instead uses the model's common release path.
export function release<W, C, D>(s: Session<W, C, D>, pending: Movement<C> | null) {
  if (!pending?.release || s.status !== "running") return s;
  return submit(s, s.ticket, pending.release.command).session ?? pause(s, "input-limit");
}

// Yield the main thread at least once per simulated second. A gap between
// these batches is reading time, never an invitation to catch up. Keep
// every sample on the same integrator used by the real-time clock.
export function advanceSteps<W, C, D>(s: Session<W, C, D>, work: Movement<C>) {
  const samples: Sample<W>[] = [];
  let left = work.left;
  while (s.status === "running" && left && samples.length < 1000 / stepMs) {
    const before = s.tick;
    s = frame(s, s.anchor / 1000 + stepMs);
    if (s.tick === before || s.world === null) break;
    samples.push({ tick: s.tick, world: s.world });
    left--;
  }
  if (left === 0 && work.release && s.status === "running") {
    const before = s.tick;
    s = frame(release(s, work), s.anchor / 1000 + stepMs);
    if (s.tick !== before && s.world !== null) samples.push({ tick: s.tick, world: s.world });
  }
  const pending = s.status === "running" && left > 0 ? { ...work, left } : null;
  return { session: s, samples, pending };
}

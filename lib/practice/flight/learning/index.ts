// A small, in-memory record of the pilot projection. No command authority,
// world snapshots, controller record or media reach this layer.
import {
  choose, coachSeat, observe, startCoach, type Choice, type CoachSeat, type Entry, type Mode,
  type Observation, type Task,
} from "../coach";

export type Pace = "live" | "half" | "steps";
export type Support = Readonly<{ type: "pilot" | "armed" | "control"; name: string }>;
export type Receipt = Readonly<{ tick: number; channel: string; text: string }>;
export type Scan = Readonly<{
  phase: string; panel: string; routing: string; aids: readonly Support[];
  // The latest receipt stays in view. Earlier arrivals in this interval
  // share the panel sample, never its timestamp.
  heard: Receipt | null; earlier?: readonly Receipt[];
  task: Task | null; handling: boolean; radio: boolean; yoke: Observation["yoke"];
}>;
export type Lesson<S> = Readonly<{ mode: Mode; scan: (view: S, after: number) => Scan; supplied?: string }>;
export type Moment = Pick<Scan, "phase" | "panel" | "routing" | "heard" | "earlier"> & Readonly<{
  tick: number; pace: Pace; action: string | null; aid: string | null;
}>;
export type Record = Readonly<{
  began: number; supplied?: string; explanation?: string; moments: readonly Moment[]; omitted: number;
  coaching: readonly Entry[]; clipped: number; paces: readonly Pace[]; assistance: readonly Support[];
}>;
export type Guidance = Readonly<{
  visible: boolean; coach: CoachSeat; request: (ticket: object, choice: Choice) => void;
  show: (visible: boolean) => void; answer: (ticket: object, text: string) => void;
  response: string | null; orientation: Moment;
}>;

// Up to an hour of quiet cruise at 5 s spacing. Changes in the
// phase, pace, radio or assistance also get a sample. Keep the beginning
// separately so omitted moments cannot silently change ownership.
export const limit = 720;
export function record<S>(lesson: Lesson<S>, run: string, branch: number, began: number) {
  const base = { run, branch, tick: began, task: null, handling: false, traffic: false,
    yoke: "pilot", radio: false, editing: false } as const;
  let coach = startCoach(base);
  if (lesson.mode === "guided") coach = choose(coach, coach.ticket, "guided");
  let open = false;
  const moments: Moment[] = [];
  const paces = new Set<Pace>();
  const assistance = new Map<string, Support>();
  let sampledThrough = began;
  let omitted = 0;
  let explanation: string | undefined;
  function explain(text: string) {
    if (text.trim() && text.length <= 600) explanation = text;
  }
  function sample(seat: S, tick: number, pace: Pace, editing: boolean, action: string | null) {
    const { task, handling, radio, yoke, aids, ...visible } = lesson.scan(seat, sampledThrough);
    sampledThrough = tick;
    const aid = aids.map(item => {
      assistance.set(item.type + "/" + item.name, item);
      const prefix = item.type === "pilot" ? "Pilot · " : item.type === "armed" ? "Armed · " : "";
      return prefix + item.name;
    }).join(" · ") || null;
    const current: Moment = { ...visible, tick, pace, action, aid };
    const last = moments.at(-1);
    paces.add(pace);
    // A stop at the same paused sample is one moment in the replay.
    if (last && action === "Stopped" && last.tick === tick && last.pace === pace
      && last.aid === aid && last.phase === current.phase && last.panel === current.panel && last.routing === current.routing) {
      moments[moments.length - 1] = { ...last, action };
    } else if (!last || tick - last.tick >= 100 || pace !== last.pace || aid !== last.aid
      || visible.routing !== last.routing || visible.phase !== last.phase || visible.heard?.tick !== last.heard?.tick
      || (action && (last.tick !== tick || action !== last.action))) {
      moments.push(current);
      if (moments.length > limit) {
        omitted++;
        moments.shift();
      }
    }
    const observation = { ...base, tick, task, handling, radio, editing, yoke };
    // Recording a question only when requested avoids claiming that the
    // student received help just because a quiet window existed.
    coach = observe(coach, { ...observation, closed: !open });
    return current;
  }
  function guide(orientation: Moment, update: (act: () => void) => void): Guidance {
    return {
      visible: open, coach: coachSeat(coach), orientation, response: coach.attempt,
      show(visible) { update(() => { open = visible; }); },
      request(ticket, choice) {
        update(() => { if (open) coach = choose(coach, ticket, choice); });
      },
      answer(ticket, text) {
        update(() => {
          if (!open || ticket !== coach.ticket || coach.mode !== "guided" || !text.trim() || text.length > 400
            || !coachSeat(coach).cue || coach.stage !== "observe") return;
          coach = observe(coach, coach.observation, { kind: "attempt", text });
        });
      },
    };
  }
  function review(): Record {
    return {
      began, supplied: lesson.supplied, explanation, moments: [...moments], omitted, paces: [...paces],
      assistance: [...assistance.values()], coaching: coach.history, clipped: coach.omitted,
    };
  }
  return { sample, guide, review, explain, mode: () => coach.mode };
}

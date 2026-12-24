// Two private examples of the adapter. The clock, disclosure of received
// material and control handoffs belong to this host, never to the coach.
import { MAX_CALL_LENGTH, parseCall } from "../calls";
import { services } from "../fixtures/localLesson";
import { observeRamp, startRamp, type RampSession } from "../rampPhase";
import { frame, pause, resume, stepMs, submit, type Session } from "../session";
import { choose, coachSeat, observe, startCoach, workload, type Choice, type Coach, type Observation, type Task } from ".";
import { airEnd, cruiseSeat, pullTicks, startCruise } from "./cruise";

const west: Task = {
  id: "West ramp · G1",
  question: "Which parts of the instruction would you read back?",
  hint: "Which words gave you a limit? Compare them with your own call.",
  example: "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of Runway 27, Skyhawk 734KT.",
};
const copy: Task = {
  id: "Alfa · First excerpt",
  question: "What could you prepare now? What can wait?",
  hint: "Which field, issue and conditions did you actually hear? Leave gaps open.",
  example: "My first lines would be “Alder Bend · Alfa 1800Z · wind calm.” I’d add other fields only as I heard them.",
};
const later: Task = {
  id: "Alfa · Next excerpt",
  question: "What would you confirm before using that copy?",
  hint: "Compare the altimeter setting, runway and notice with your earlier note.",
  example: "Alder Bend · Alfa 1800Z · calm · visibility ten · sky clear · 29.92 · Runway 27 · birds near river.",
};

type Scenario = { kind: "ramp"; clock: RampSession }
  | { kind: "cruise"; clock: ReturnType<typeof startCruise> };
export type Exercise = Scenario["kind"] | "unresolved";
export type Bench = Readonly<{
  scene: Scenario;
  coach: Coach;
  editing: boolean;
  stopped: boolean;
}>;
export type Action =
  | { kind: "coach"; choice: Choice; ticket: object }
  | { kind: "compose" | "cancel" | "pause" | "stop" | "listen" | "pull" }
  | { kind: "play"; now: number }
  | { kind: "handoff"; yoke: "pilot" | "assist" }
  | { kind: "commit"; text: string };
export const textLimit = Math.min(320, MAX_CALL_LENGTH);

// Used before the coach joins or for one committed action. Never advance
// through a live sequence here, since only the final clock is returned.
function timed<W, C, D>(clock: Session<W, C, D>, ticks: number, ...commands: NoInfer<C>[]) {
  let active = resume(clock, 0);
  for (const command of commands) {
    const submitted = submit(active, active.ticket, command);
    if (!submitted.session) return clock;
    active = submitted.session;
  }
  for (let i = 1; i <= ticks && active.status === "running"; i++) active = frame(active, i * stepMs);
  return pause(active);
}

function prepared(run: string): Scenario {
  // Prior crew only. Establish the actual radio, broadcast and G1, without
  // a pilot answer, injected receipt, route drawing or fabricated authority.
  const first = timed(startRamp(run, { kind: "ready", trial: "normal" }), 184,
    { kind: "com", action: { kind: "transfer", com: 2 } },
    { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  const clock = timed(first, 600, {
    kind: "call", turn: observeRamp(first.world!).ground.turn,
    text: "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.",
  }, { kind: "com", action: { kind: "monitor", com: 2, on: false } });
  if (observeRamp(clock.world!).cue?.revision !== "G1") throw new Error("Missing initial Ground instruction");
  return { kind: "ramp", clock };
}

export function seat(s: Scenario) {
  if (s.kind === "cruise") return { kind: "cruise", ...cruiseSeat(s.clock.world!) } as const;
  const { cue, ground, busy, captions, settings, limitation } = observeRamp(s.clock.world!);
  const channel = services.ground.channelKHz;
  const received = captions.filter(c => c.channelKHz === channel);
  const heard = received.findLast(c => c.text === cue?.words);
  const recent = received.filter(c => c.tick > (heard?.tick ?? 0)).slice(-2);
  return {
    kind: "ramp", heard, revision: cue?.revision, recent, assist: settings.assist, busy: ground.busy || busy.includes(channel),
    notice: ground.notice, received,
    stop: limitation || (ground.ended ? "End of the radio exercise" : null),
  } as const;
}

const canPull = (scene: Scenario) => scene.kind === "cruise" && !scene.clock.world!.assist
  && scene.clock.tick + pullTicks <= airEnd;

export function desk(b: Bench) {
  return {
    view: seat(b.scene), coaching: coachSeat(b.coach), paused: b.scene.clock.status === "paused",
    done: b.scene.kind === "cruise" && b.scene.clock.tick >= airEnd,
    canPull: canPull(b.scene),
    last: b.coach.history.findLast(e => e.kind === "attempt" || e.kind === "call"),
  } as const;
}

export function result(b: Bench, draft: string) {
  const pulls = b.scene.kind === "cruise" ? b.scene.clock.history
    .filter(e => e.source === "pilot" && e.kind === "pull").map(e => e.tick) : [];
  return { view: seat(b.scene), history: b.coach.history, omitted: b.coach.omitted, pulls, draft } as const;
}
export type Result = ReturnType<typeof result>;
export type Desk = ReturnType<typeof desk>;

function sample(scene: Scenario, editing: boolean): Observation {
  const view = seat(scene);
  const { run, branch, tick } = scene.clock;
  const yoke = view.assist ? "assist" : "pilot";
  if (view.kind === "ramp") return {
    run, branch, tick, yoke, editing, radio: view.busy, handling: !!view.stop, traffic: false,
    task: view.heard && view.revision === "G1" ? west : null,
  };
  return {
    run, branch, tick, yoke, editing, radio: view.radio, handling: view.handling || !!view.stop,
    traffic: view.unresolved, task: view.weather.length >= 10 ? later : copy,
  };
}

export function open(exercise: Exercise, run: string): Bench {
  const scene: Scenario = exercise === "ramp" ? prepared(run) : {
    kind: "cruise", clock: startCruise(run, exercise === "unresolved" ? "unresolved" : "resolved"),
  };
  return { scene, coach: startCoach(sample(scene, false)), editing: false, stopped: false };
}

function publish(b: Bench, scene: Scenario, editing = false, text?: string): Bench {
  const question = sample(scene, editing);
  if (!text) return { ...b, scene, editing, coach: observe(b.coach, question) };
  const call = scene.kind === "ramp" ? parseCall(text) : null;
  const attempt = !call || (["readback", "correction"].includes(call.intent)
    && call.fields.some(f => ["runway", "taxiway", "cross", "holdShort"].includes(f.kind)));
  return { ...b, scene, editing, coach: observe(b.coach, question, { kind: attempt ? "attempt" : "call", text }) };
}

function pauseScene(s: Scenario): Scenario {
  return s.kind === "ramp" ? { ...s, clock: pause(s.clock) } : { ...s, clock: pause(s.clock) };
}

function resumeScene(s: Scenario, now: number): Scenario {
  return s.kind === "ramp" ? { ...s, clock: resume(s.clock, now) } : { ...s, clock: resume(s.clock, now) };
}

function draw(b: Bench, now: number): Bench {
  const s = b.scene;
  if (b.stopped || s.clock.status !== "running") return b;
  const next: Scenario = s.kind === "ramp" ? { ...s, clock: frame(s.clock, now) } : { ...s, clock: frame(s.clock, now) };
  if (next.clock === s.clock) return b;
  return publish(b, next.kind === "cruise" && next.clock.tick >= airEnd ? pauseScene(next) : next);
}

// Only render the final frame of a shortcut. Keep every observation in
// between, even if a whole radio exchange fits inside one Listen action.
function advanceShortcut(b: Bench, active: Scenario, ticks: number): Bench {
  let next: Bench = { ...b, scene: active };
  const startMs = active.clock.anchor / 1000;
  for (let i = 1; i <= ticks && next.scene.clock.status === "running"; i++) {
    next = draw(next, startMs + i * stepMs);
  }
  return publish(next, pauseScene(next.scene));
}

// Observe each committed step so a slower display cannot place assistance
// after the start of an interruption. Pass anything outside the session's
// five-step window straight through for its lag check, never catch up.
export function pulse(b: Bench, now: number): Bench {
  const { anchor } = b.scene.clock;
  const elapsed = Math.round(now * 1000) - anchor;
  const interval = stepMs * 1000;
  if (!Number.isSafeInteger(elapsed) || elapsed > 5 * interval) return draw(b, now);
  let next = b;
  for (let offset = interval; offset < elapsed; offset += interval) {
    next = draw(next, (anchor + offset) / 1000);
  }
  return draw(next, now);
}

export function act(b: Bench, a: Action): Bench {
  if (b.stopped) return b;
  const s = b.scene;
  const paused = s.clock.status === "paused";
  switch (a.kind) {
    case "stop": return { ...b, scene: pauseScene(s), stopped: true };
    case "pause": return paused ? b : publish(b, pauseScene(s));
    case "coach": {
      const coach = choose(b.coach, a.ticket, a.choice);
      return coach === b.coach ? b : { ...b, coach };
    }
    case "compose": {
      const current = seat(s);
      if (current.stop || b.editing || (current.kind === "ramp" && current.busy)) return b;
      return publish(b, pauseScene(s), true);
    }
    case "cancel": return b.editing ? publish(b, s) : b;
    case "commit": {
      if (!b.editing || !paused || !a.text.trim() || a.text.length > textLimit) return b;
      if (s.kind === "cruise") return publish(b, s, false, a.text);
      const ground = observeRamp(s.clock.world!).ground;
      const clock = timed(s.clock, 1, { kind: "call", turn: ground.turn, text: a.text });
      const last = observeRamp(clock.world!).ground.journal.at(-1);
      return last?.source === "pilot" && last.tick === clock.tick && last.text === a.text
        ? publish(b, { ...s, clock }, false, a.text) : b;
    }
  }
  if (b.editing || seat(s).stop) return b;
  if (a.kind === "handoff") {
    if (s.kind !== "cruise" || a.yoke === b.coach.observation.yoke
      || (a.yoke === "assist" && (!paused || s.clock.tick >= airEnd || workload(b.coach.observation)))) return b;
    return publish(b, { ...s, clock: timed(pause(s.clock), 1, a) });
  }
  if (!paused || (s.kind === "cruise" && s.clock.tick >= airEnd)) return b;
  switch (a.kind) {
    case "play": return publish(b, resumeScene(s, a.now));
    case "listen": {
      const end = s.kind === "ramp" ? s.clock.tick + 600 : [1001, 1080, 1340, airEnd].find(t => t > s.clock.tick)!;
      return advanceShortcut(b, resumeScene(s, 0), end - s.clock.tick);
    }
    case "pull": {
      if (s.kind !== "cruise" || !canPull(s)) return b;
      const active = resume(s.clock, 0);
      const { session } = submit(active, active.ticket, { kind: "pull" });
      return session ? advanceShortcut(b, { ...s, clock: session }, pullTicks) : b;
    }
  }
}

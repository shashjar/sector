import { describe, expect, it } from "vitest";
import { readClearance } from "../clearances";
import { stepMs } from "../session";
import { choose, coachSeat, historyLimit, instructor, observe, options, startCoach, workload, type Choice, type Observation } from ".";
import { act, desk, open, pulse, result, seat, type Bench } from "./bench";

const initial: Observation = {
  run: "r", branch: 0, tick: 0, yoke: "pilot", handling: false, traffic: false, radio: false, editing: false,
  task: { id: "a", question: "What matters?", hint: "Check the call.", example: "One example" },
};
const coach = () => startCoach(initial);
const words = (text: string) => ({ kind: "attempt" as const, text });
function pick(b: Bench, choice: Choice) {
  return act(b, { kind: "coach", choice, ticket: b.coach.ticket });
}
function commit(b: Bench, text: string) {
  return act(act(b, { kind: "compose" }), { kind: "commit", text });
}

describe("the coach only sees a pilot observation", () => {
  it("offers no unsolicited answer and requires both an attempt and an explicit hint before an example", () => {
    const quiet = coach();
    expect(instructor(quiet)).toBeNull();
    const guided = choose(quiet, quiet.ticket, "guided");
    expect(instructor(guided)).toBe("What matters?");
    expect(JSON.stringify(coachSeat(guided))).not.toContain("One example");
    expect(coachSeat(guided)).not.toHaveProperty("history");
    expect(choose(guided, guided.ticket, "hint")).toBe(guided);
    expect(choose(guided, guided.ticket, "example")).toBe(guided);
    const unable = choose(guided, guided.ticket, "unable");
    const later = observe(unable, { ...initial, tick: 10000 });
    expect(instructor(later)).toBeNull();
    expect(later.history).toBe(unable.history);
    expect(later.attempt).toBeNull();
    expect(options(later)).toEqual(["independent", "return"]);
    const back = choose(later, later.ticket, "return");
    expect(instructor(back)).toBe("What matters?");
    expect(choose(back, guided.ticket, "defer")).toBe(back);
    expect(choose(quiet, back.ticket, "guided")).toBe(quiet);
  });

  it("arbitrates every alert combination and drops stale requests and shown answers on interruption", () => {
    const g = choose(coach(), {}, "guided"); // A foreign ticket cannot arm it.
    expect(g.mode).toBe("independent");
    const ready = choose(g, g.ticket, "guided");
    const tried = observe(ready, initial, words("first"));
    const hint = choose(tried, tried.ticket, "hint");
    for (let i = 1; i < 16; i++) {
      const busy = { ...initial, handling: !!(i & 8), traffic: !!(i & 4), radio: !!(i & 2), editing: !!(i & 1) };
      expect(workload(busy)).toBe(i >= 8 ? "handling" : i >= 4 ? "traffic" : i >= 2 ? "radio" : "editing");
      const interrupted = observe(hint, busy);
      expect(instructor(interrupted)).toBeNull();
      expect(options(interrupted)).toEqual([]);
      expect(choose(interrupted, interrupted.ticket, "example")).toBe(interrupted);
      const quiet = observe(interrupted, initial);
      expect(choose(quiet, hint.ticket, "example")).toBe(quiet);
      expect(quiet.stage).toBe("attempt");
      expect(quiet.help).toBe("hint");
    }
    const replaced = observe(hint, { ...initial, task: { ...initial.task!, id: "b" } });
    expect([replaced.stage, replaced.attempt]).toEqual(["observe", null]);
    expect(choose(replaced, replaced.ticket, "example")).toBe(replaced);
    expect(observe(hint, { ...initial, branch: 1 })).toBe(hint);
    expect(observe(hint, { ...initial, run: "other" })).toBe(hint);
    expect(observe(hint, { ...initial, tick: -1 })).toBe(hint);
  });

  it("keeps refusal across interruptions, preserves prior help and labels bounded history", () => {
    const c = coach();
    const tried = observe(choose(c, c.ticket, "guided"), initial, words("original"));
    const no = choose(tried, tried.ticket, "decline");
    const returned = observe(observe(no, { ...initial, traffic: true }), initial);
    expect(returned.aside).toBe("decline");
    expect(instructor(returned)).toBeNull();
    const requested = choose(returned, returned.ticket, "return");
    const hint = choose(requested, requested.ticket, "hint");
    const example = choose(hint, hint.ticket, "example");
    const silent = choose(example, example.ticket, "independent");
    let state = observe(silent, initial, words("second"));
    expect(state.history.filter(h => h.kind === "attempt").map(e => [e.text, e.help]))
      .toEqual([["original", "none"], ["second", "example"]]);
    expect(instructor(state)).toBeNull();
    for (let tick = 1; tick < 200; tick++) state = observe(state, { ...initial, tick }, words("again"));
    expect(state.history).toHaveLength(historyLimit);
    expect(state.history[0].sequence).toBe(state.omitted + 1);
    expect(state.history.at(-1)).toMatchObject({ run: "r", branch: 0, tick: 199 });
  });

  it("cannot reach an unsolicited example along any path through the single-task policy", () => {
    // Ignore clock, identities and previous wording. For a fixed task only
    // the decision state, presence of an attempt and active demands matter.
    const queue = [coach()];
    const seen = new Set<string>();
    const choices: Choice[] = ["independent", "guided", "defer", "unable", "return", "decline", "hint", "example"];
    while (queue.length) {
      const c = queue.pop()!;
      const { editing, radio, traffic, handling } = c.observation;
      const id = [c.mode, c.aside, c.stage, c.help, !!c.attempt, editing, radio, traffic, handling].join("/");
      if (seen.has(id)) continue;
      seen.add(id);
      const busy = editing || radio || traffic || handling;
      if (busy || c.mode === "independent" || c.aside) expect(instructor(c)).toBeNull();
      if (c.stage === "hint" || c.stage === "example") expect(c.attempt).toBeTruthy();
      for (const choice of choices) {
        const next = choose(c, c.ticket, choice);
        if (busy) expect(next).toBe(c);
        if (next === c) continue;
        if (choice === "example") expect(c.stage).toBe("hint");
        expect(choose(next, c.ticket, "guided")).toBe(next);
        queue.push(next);
      }
      for (let i = 0; i < 16; i++) queue.push(observe(c, {
        ...initial, handling: !!(i & 8), traffic: !!(i & 4), radio: !!(i & 2), editing: !!(i & 1),
      }));
      queue.push(observe(c, c.observation, words("pilot")), observe(c, c.observation, { kind: "call", text: "stand by" }));
    }
  });
});

describe("private examples use the existing controller and aircraft", () => {
  it("observes a complete intervening transmission even when Listen lands on another quiet tick", () => {
    function play(b: Bench, ticks: number) {
      let next = act(b, { kind: "play", now: 0 });
      for (let i = 1; i <= ticks; i++) next = pulse(next, i * stepMs);
      return act(next, { kind: "pause" });
    }
    const guided = pick(open("ramp", "intervening"), "guided");
    const call = commit(guided, "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of Runway 27, Skyhawk 734KT.");
    const shown = pick(play(call, 949 - call.scene.clock.tick), "hint");
    expect(shown.coach.stage).toBe("hint");
    const continuous = play(shown, 600);
    const skipped = act(shown, { kind: "listen" });
    const view = seat(skipped.scene);
    if (view.kind !== "ramp" || skipped.scene.kind !== "ramp") throw new Error();
    expect(skipped.scene.clock.tick).toBe(1549);
    expect(view.recent.at(-1)).toMatchObject({ tick: 1035, text: expect.stringContaining("743KT") });
    expect(readClearance(skipped.scene.clock.world!.station.ground.ledger)).toMatchObject({ acknowledged: true });
    expect(skipped.coach.history).toEqual(continuous.coach.history);
    expect(skipped.coach.history.findLast(e => e.kind === "interrupt")).toMatchObject({ tick: 968 });
    expect(skipped.coach.stage).toBe("attempt");
    expect(skipped.coach.help).toBe("hint");
    expect(act(skipped, { kind: "coach", ticket: shown.coach.ticket, choice: "example" })).toBe(skipped);
  });

  it("interrupts a cue on the first control input of a half-second pull", () => {
    const guided = pick(open("cruise", "pitch"), "guided");
    const moved = act(guided, { kind: "pull" });
    expect(moved.scene.clock.tick).toBe(950);
    expect(result(moved, "").pulls).toEqual([941]);
    expect(moved.coach.history.at(-1)).toMatchObject({ kind: "interrupt", tick: 941 });
  });

  it.each([
    "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of Runway 27, Skyhawk 743KT.",
    "Alfa, Skyhawk 734KT.",
  ])("preserves a pilot attempt without acknowledging G1 for %s", text => {
    const attempt = commit(pick(open("ramp", "practice"), "guided"), text);
    const listened = act(attempt, { kind: "listen" });
    expect(listened.coach.attempt).toBe(text);
    if (listened.scene.kind !== "ramp") throw new Error();
    expect(readClearance(listened.scene.clock.world!.station.ground.ledger)).toMatchObject({ acknowledged: false });
  });

  it("keeps clarifications and unrecognized wording without treating them as readback attempts", () => {
    const b = pick(open("ramp", "repeat"), "guided");
    const first = seat(b.scene);
    if (first.kind !== "ramp") throw new Error();
    const asks = ["Ground N734KT say again.", "Unable, N734KT.", "Not sure I heard you."];
    for (const text of asks) {
      const next = act(commit(b, text), { kind: "listen" });
      expect(next.coach.history.find(h => h.kind === "call")?.text).toBe(text);
      expect(next.coach.attempt).toBeNull();
      expect(pick(next, "hint")).toBe(next);
      const radio = seat(next.scene);
      if (radio.kind !== "ramp") throw new Error();
      if (text === asks[0]) expect(radio.heard!.tick).toBeGreaterThan(first.heard!.tick);
    }
  });

  it("never acknowledges a clearance for a learner and preserves an actual unaided omission", () => {
    const before = open("ramp", "west");
    const attempt = commit(pick(before, "guided"), "Runway 27 via Alpha, cross 18 at Alpha, Bravo, Skyhawk 734KT.");
    expect(workload(attempt.coach.observation)).toBe("radio");
    expect(pick(attempt, "hint")).toBe(attempt);
    const quiet = act(attempt, { kind: "listen" });
    const view = seat(quiet.scene);
    if (view.kind !== "ramp" || quiet.scene.kind !== "ramp") throw new Error();
    expect(view.recent.at(-1)?.text).toMatch(/read back hold short instruction/i);
    const station = quiet.scene.clock.world!.station;
    expect(readClearance(station.ground.ledger)).toMatchObject({ status: "received", acknowledged: false });
    const example = pick(pick(quiet, "hint"), "example");
    expect(example.scene).toBe(quiet.scene);
    expect(instructor(example.coach)).toContain("hold short of Runway 27");
    expect(readClearance(station.ground.ledger)).toMatchObject({ acknowledged: false });
    const answer = "Hold short of 27, Skyhawk 734KT.";
    const repaired = act(commit(example, answer), { kind: "listen" });
    if (repaired.scene.kind !== "ramp") throw new Error();
    expect(readClearance(repaired.scene.clock.world!.station.ground.ledger)).toMatchObject({ acknowledged: true });
    expect(repaired.coach.history.filter(h => h.kind === "attempt").map(h => h.help)).toEqual(["none", "example"]);
    expect(repaired.coach.history.findLast(h => h.kind === "attempt")?.text).toBe(answer);
    expect(repaired.scene.clock.world!.track.aircraft.speedMps).toBe(0);
  });

  it("delivers simultaneous weather and traffic, protects the call and permits a legitimate deferral", () => {
    const start = pick(open("cruise", "air"), "guided");
    const deferred = pick(start, "defer");
    const radio = act(deferred, { kind: "listen" });
    expect(workload(radio.coach.observation)).toBe("radio");
    expect(pick(radio, "return")).toBe(radio);
    const traffic = act(radio, { kind: "listen" });
    const v = seat(traffic.scene);
    if (v.kind !== "cruise") throw new Error();
    expect(v.traffic).toMatchObject({ tick: 1080, text: "Skyhawk 734KT, traffic ahead." });
    expect(v.weather.at(-1)).toMatchObject({ tick: 1080, text: "Altimeter 29.92." });
    expect(workload(traffic.coach.observation)).toBe("traffic");
    expect(instructor(traffic.coach)).toBeNull();
    const quiet = act(traffic, { kind: "listen" });
    expect(quiet.coach.aside).toBe("defer");
    const returned = pick(quiet, "return");
    expect(returned.coach.attempt).toBeNull();
    const edited = act(returned, { kind: "compose" });
    expect(act(edited, { kind: "listen" })).toBe(edited);
    const noted = act(edited, { kind: "commit", text: "29.91" });
    expect(noted.scene.clock.tick).toBe(1340);
    const later = act(pick(noted, "hint"), { kind: "listen" });
    expect(later.coach.stage).toBe("observe");
    expect(later.coach.history.find(h => h.kind === "attempt")?.text).toBe("29.91");
    expect(later.scene.clock.tick).toBe(2000);
    if (later.scene.kind !== "cruise") throw new Error();
    const f = later.scene.clock.world!.flight;
    expect(f.systems.fuelL).toBeCloseTo(71.5, 8);
    expect(f.air.positionM[1]).toBeCloseTo(-11112 + 45 * 100, 8);
  });

  it("keeps help suppressed if the second weather excerpt arrives without a traffic update", () => {
    function finish(exercise: "cruise" | "unresolved") {
      const guided = pick(commit(open(exercise, "compare"), "Alfa"), "guided");
      const shown = pick(guided, "hint");
      let b = shown;
      for (let i = 0; i < 4; i++) b = act(b, { kind: "listen" });
      expect(act(b, { kind: "coach", ticket: shown.coach.ticket, choice: "example" })).toBe(b);
      return b;
    }
    const normal = finish("cruise");
    const unresolved = finish("unresolved");
    const a = seat(normal.scene), b = seat(unresolved.scene);
    if (a.kind !== "cruise" || b.kind !== "cruise") throw new Error();
    expect(a.scan).toEqual(b.scan);
    expect(a.weather).toHaveLength(10);
    expect(a.weather).toEqual(b.weather);
    expect([a.unresolved, b.unresolved]).toEqual([false, true]);
    expect(instructor(normal.coach)).toContain("confirm");
    expect(instructor(unresolved.coach)).toBeNull();
    expect(options(unresolved.coach)).toEqual([]);
    expect(unresolved.coach.history.filter(h => h.source === "instructor" && h.tick >= 1001)).toEqual([]);
    const stopped = act(unresolved, { kind: "stop" });
    const review = result(stopped, "29.9");
    expect(JSON.stringify(review)).not.toMatch(/no longer a factor|What would you confirm/);
    expect(review.draft).toBe("29.9");
  });

  it("requires explicit takeover, denies silent intervention and preserves latches on pause", () => {
    const guided = pick(open("cruise", "crew"), "guided");
    const centered = act(guided, { kind: "handoff", yoke: "assist" });
    expect(centered.coach.observation.yoke).toBe("assist");
    expect(act(centered, { kind: "pull" })).toBe(centered);
    const running = act(centered, { kind: "play", now: 500 });
    const paused = pulse(running, 810);
    expect(paused.scene.clock.reason).toBe("lag");
    expect(paused.coach.observation.yoke).toBe("assist");
    const pilot = act(paused, { kind: "handoff", yoke: "pilot" });
    const moved = act(pilot, { kind: "pull" });
    expect(result(moved, "").pulls).toEqual([943]);
    expect(workload(moved.coach.observation)).toBe("handling");
    expect(instructor(moved.coach)).toBeNull();
    expect(moved.coach.history.filter(h => h.kind === "yoke").map(h => [h.tick, h.text])).toEqual([
      [941, "Center yoke assist took pitch and roll"], [942, "Pilot took pitch and roll"],
    ]);
    if (moved.scene.kind !== "cruise") throw new Error();
    expect(moved.scene.clock.world!.flight.air.pitchDeg).toBeGreaterThan(4);
    const stopped = act(moved, { kind: "stop" });
    expect(act(stopped, { kind: "play", now: 900 })).toBe(stopped);
    expect(pulse(stopped, 1000)).toBe(stopped);
  });

  it("fits deliberate inputs inside the excerpt while keeping the final takeover available", () => {
    let b = act(open("cruise", "end"), { kind: "play", now: 0 });
    for (let now = 250; now <= 52_500; now += 250) b = pulse(b, now);
    const full = act(b, { kind: "pause" });
    expect(full.scene.clock.tick).toBe(1990);
    expect(desk(full).canPull).toBe(true);
    expect(act(full, { kind: "pull" }).scene.clock.tick).toBe(2000);
    const partial = act(pulse(b, 52_550), { kind: "pause" });
    expect(desk(partial).canPull).toBe(false);
    expect(act(partial, { kind: "pull" })).toBe(partial);
    const centered = act(partial, { kind: "handoff", yoke: "assist" });
    const end = act(centered, { kind: "listen" });
    expect(end.scene.clock.tick).toBe(2000);
    expect(end.coach.observation.yoke).toBe("assist");
    const back = act(end, { kind: "handoff", yoke: "pilot" });
    expect(back.coach.observation.yoke).toBe("pilot");
    expect(back.scene.clock.tick).toBe(2001);
    expect(act(back, { kind: "play", now: 80_000 })).toBe(back);
    expect(act(back, { kind: "handoff", yoke: "assist" })).toBe(back);
  });

  it("does not share an old question, hold or mode across a stopped attempt, even at the same tick", () => {
    const former = pick(open("cruise", "first"), "guided");
    const tried = commit(former, "Alfa");
    const active = act(tried, { kind: "handoff", yoke: "assist" });
    expect(act(active, { kind: "coach", ticket: tried.coach.ticket, choice: "hint" })).toBe(active);
    const stopped = act(active, { kind: "stop" });
    expect(act(stopped, { kind: "handoff", yoke: "pilot" })).toBe(stopped);
    const fresh = open("cruise", "second");
    expect(fresh.coach.observation.tick).toBe(former.coach.observation.tick);
    expect(fresh.coach.observation.yoke).toBe("pilot");
    expect(fresh.coach.history).toHaveLength(0);
    expect(act(fresh, { kind: "coach", ticket: former.coach.ticket, choice: "guided" })).toBe(fresh);
  });

  it("records the same interruption tick on fast and slow displays without masking a protective pause", () => {
    const start = act(pick(open("cruise", "clock"), "guided"), { kind: "play", now: 0 });
    const run = (delta: number) => {
      let b = start;
      for (let now = delta; now <= 22_000; now += delta) b = pulse(b, now);
      return b;
    };
    const batched = run(250);
    expect(batched.coach.history).toEqual(run(50).coach.history);
    expect(batched.coach.history.find(e => e.kind === "interrupt")).toMatchObject({ tick: 1001, ordinal: 1 });
    expect(batched.coach.history.at(-1)).toMatchObject({ tick: 1340, kind: "question" });
    const stalled = pulse(start, 250.001);
    expect(stalled.scene.clock.reason).toBe("lag");
    expect(stalled.scene.clock.tick).toBe(940);
    expect(stalled.coach.history).toBe(start.coach.history);
  });

  it("protects an in-progress reply from elapsed time, bare Enter and accidental control changes", () => {
    const b = pick(open("ramp", "typing"), "guided");
    const edited = act(act(b, { kind: "play", now: 0 }), { kind: "compose" });
    expect(pulse(edited, 1000)).toBe(edited);
    expect(act(edited, { kind: "play", now: 2000 })).toBe(edited);
    expect(act(edited, { kind: "commit", text: "  " })).toBe(edited);
    expect(act(edited, { kind: "pull" })).toBe(edited);
    expect(act(edited, { kind: "handoff", yoke: "assist" })).toBe(edited);
    expect(edited.scene.clock.world).toEqual(b.scene.clock.world);
    const canceled = act(edited, { kind: "cancel" });
    expect(canceled.scene.clock.status).toBe("paused");
    expect(canceled.coach.attempt).toBeNull();
    expect(options(canceled.coach)).not.toContain("hint");
    expect(act(canceled, { kind: "commit", text: "stale" })).toBe(canceled);
  });
});

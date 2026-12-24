import { describe, expect, it } from "vitest";
import { status } from "../checklists";
import type { ControlAction } from "../input";
import { beginPreflight, changePreflight, type PreflightAction } from "../preflight";
import { stops, type Check } from "../runup";
import { checkpoint, fork, frame, pause, resume, stepMs, submit } from "../session";
import {
  compareBrief, observeRamp, practiceHold, reference, startRamp, type RampCommand, type RampEntry, type Revision,
} from ".";

const ask = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
const repeat = "Ground, N734KT, say again.";
const g1 = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.";
const g2 = "Alpha, hold short of runway 18, N734KT.";
const g3 = "Cross Runway 18 at Alpha, taxi via Alpha, Bravo, hold short of 27 at Bravo, N734KT";
const charlie = "Via Alpha, Charlie, hold short of 27 at Charlie, N734KT";

function control(action: ControlAction): RampCommand {
  return { kind: "control", frame: { source: "keyboard", actions: [action] } };
}
const throttle = (value: number) => control({ kind: "set", control: "throttle", value });
const parking = (value: boolean) => control({ kind: "set", control: "parkingBrake", value });
const brake = control({ kind: "hold", control: "brake", value: 1 });

// Timed inputs through the same session as the view. No injected poses,
// receipts, checklist marks, power, clock skips or replacements of the ledger.
class Pilot {
  session: ReturnType<typeof startRamp>;
  constructor(entry: RampEntry = { kind: "ready", trial: "normal" }) {
    this.session = startRamp("taxi", entry);
  }
  get world() { return this.session.world!; }
  get seat() { return observeRamp(this.world); }
  run(n: number, ...commands: RampCommand[]) {
    let active = resume(this.session, 0);
    for (const c of commands) active = submit(active, active.ticket, c).session!;
    for (let i = 1; i <= n && active.status === "running"; i++) active = frame(active, i * stepMs);
    return active;
  }
  step(n = 1, ...commands: RampCommand[]) {
    this.session = pause(this.run(n, ...commands));
  }
  request(text: string): RampCommand {
    return { kind: "call", text, turn: this.seat.ground.turn };
  }
  call(text: string) {
    this.step(1, this.request(text));
    for (let i = 0; i < 800; i++) {
      const { pilot, ground } = this.world.station.ground.pending;
      if (!pilot && !ground) return;
      this.step();
    }
    throw new Error("Call did not settle");
  }
  sketch(revision: Revision) {
    this.step(1, { kind: "sketch", turn: this.seat.ground.turn, attempt: reference(revision) });
  }
  atis() {
    this.step(184,
      { kind: "com", action: { kind: "transfer", com: 2 } },
      { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  }
  cleared() {
    this.atis();
    this.call(ask);
    this.call(g1);
    this.sketch("G1");
    expect(this.seat.cue?.revision).toBe("G1");
  }
  accelerate() { this.step(200, parking(false), throttle(0.3)); }
  cruise(n: number) { this.step(n, throttle(0.1)); }
  turn() { this.step(158, { kind: "turn", active: true }); }
  stop() { this.step(50, throttle(0), brake); }
  mark(check: Check) {
    this.step(1, { kind: "runup", action: { kind: "record", check, tick: this.session.tick } });
  }
}

describe("Alder Bend, one clock from the ramp", { timeout: 30_000 }, () => {
  it("declines a moving park request without suppressing the pedal, motion or radio step", () => {
    const p = new Pilot();
    p.cleared();
    p.accelerate();
    const comparison = p.run(1, throttle(.1), brake);
    const moving = p.run(1, throttle(.1), parking(true), brake);
    expect(moving.status).toBe("running");
    expect(moving.world!.airplane).toEqual(comparison.world!.airplane);
    expect(moving.world!.airplane.manual).toMatchObject({ parkingBrake: false, brake: 1 });
    expect(moving.world!.track).toEqual(comparison.world!.track);
    expect(moving.world!.station.air.tick).toBe(moving.tick);
    const marks = moving.history.filter(e => e.tick === moving.tick && e.entity === "parkingBrake");
    expect(marks).toMatchObject([{ source: "pilot", kind: "declined", data: { value: true, speedMps: 4 } }]);
    p.session = pause(moving);
    const message = "Stop before setting the parking brake.";
    expect(p.seat.parkingNotice).toBe(message);
    p.step(59);
    expect(p.seat.parkingNotice).toBe(message);
    p.step();
    expect(p.seat.parkingNotice).toBeNull();
    p.step(1, parking(true));
    p.stop();
    expect(p.seat.surface).toMatchObject({ speedMps: 0, parkingBrake: false });
    expect(p.seat.parkingNotice).toBeNull();
    p.step(1, parking(true));
    expect(p.seat.surface.parkingBrake).toBe(true);
    // High thrust can overcome a set latch in this trainer.
    p.step(2, throttle(1));
    expect(p.seat.surface.speedMps).toBeGreaterThan(0);
    p.step(1, parking(false), throttle(.1));
    expect(p.seat.surface.parkingBrake).toBe(false);
    expect(p.seat.limitation).toBeNull();
  });

  it("retains an earlier unresolved preflight decision and checks only observations that actually changed", () => {
    const actions: PreflightAction[] = [
      { kind: "visit", phase: "decision" }, { kind: "decide", request: "start" },
      { kind: "visit", phase: "brief" }, { kind: "note", field: "objective", text: "Watch the aiming point" },
      { kind: "note", field: "prepare", text: "Brief the return" },
      { kind: "note", field: "defer", text: "Questions while crossing" },
      { kind: "note", field: "stop", text: "Any doubt about the route" },
      { kind: "visit", phase: "inspect" }, { kind: "observe", report: "none" }, { kind: "reply", answer: "wait" },
      { kind: "consult", aircraft: "N734KT" }, { kind: "visit", phase: "decision" },
      { kind: "plan", plan: "single" }, { kind: "reason", text: "Leave time for a debrief" },
      { kind: "decide", request: "start" },
    ];
    const unresolved = actions.slice(0, 2).reduce(changePreflight, beginPreflight("A"));
    expect(() => startRamp("taxi", { kind: "cold", trial: "normal", preflight: unresolved })).toThrow();
    const preflight = actions.reduce(changePreflight, beginPreflight("A"));
    const p = new Pilot({ kind: "cold", trial: "normal", preflight });
    const handoff = p.seat.preflight;
    expect(handoff).toMatchObject({ configuration: "cold", decision: { outcome: "requested" }, authority: null });
    expect(handoff).not.toHaveProperty("history");
    p.step(1, { kind: "checklist", action: { kind: "reveal" } }, { kind: "checklist", action: { kind: "begin" } });
    for (const index of [0, 1]) {
      p.step(1, { kind: "checklist", action: { kind: "go", index } });
      const revision = p.seat.checklist!.revision;
      p.step(1, { kind: "checklist", action: { kind: "check", index, revision } });
      expect(status(p.seat.checklist!, index)).toBe("Verified");
    }
    p.step(1, parking(false), parking(true), control({ kind: "set", control: "battery", value: true }));
    expect(status(p.seat.checklist!, 0)).toBe("Recheck");
    expect(status(p.seat.checklist!, 1)).toBe("Verified");
    p.step(1, control({ kind: "set", control: "avionics", value: true }),
      control({ kind: "set", control: "avionics", value: false }));
    expect(status(p.seat.checklist!, 1)).toBe("Recheck");
    p.step(1, { kind: "readyStudy" });
    expect(p.seat.preflight).toBe(handoff);
    expect(p.world.preflight?.history.map(h => h.outcome)).toEqual(["unresolved", "requested"]);
    expect(status(p.seat.checklist!, 1)).toBe("Recheck");
  });

  it("commits the paused kneeboard draft and selection atomically before setting aside or revealing", () => {
    const p = new Pilot({ kind: "cold", trial: "normal" });
    expect(p.seat.preflight).toBeNull();
    const draft = { kind: "edit", text: "My own recollection", start: 2, end: 6 } as const;
    p.step(1, { kind: "checklist", action: { kind: "pause" }, draft });
    expect(p.seat.checklist).toMatchObject({ draft: draft.text, selection: [2, 6], interrupted: true });
    expect(frame(p.session, 50_000)).toBe(p.session);
    p.step(1, { kind: "checklist", action: { kind: "resume" } });
    p.step(1, { kind: "checklist", action: { kind: "reveal" }, draft: { ...draft, end: 999 } });
    expect(p.seat.checklist?.stage).toBe("recall");
    const text = "A revised observation";
    p.step(1, { kind: "checklist", action: { kind: "reveal" }, draft: { ...draft, text } });
    expect(p.seat.checklist).toMatchObject({ stage: "compare", draft: text, selection: [2, 6] });
    expect(JSON.stringify(p.session.history)).not.toContain(text);
  });

  it("interrupts the actual crank on typing and withholds the disputed start even if held", () => {
    const p = new Pilot({ kind: "cold", trial: "normal" });
    const crank = p.run(19,
      control({ kind: "set", control: "battery", value: true }),
      control({ kind: "set", control: "fuelValve", value: true }),
      control({ kind: "set", control: "mixture", value: "run" }),
      control({ kind: "hold", control: "start", value: 1 }));
    expect(crank.world!.airplane.systems.engine).toMatchObject({ kind: "cranking", fueledTicks: 19 });
    expect(observeRamp(crank.world!).starter).toBe("cranking");
    const full = frame(crank, 20 * stepMs);
    expect(full.world!.starter).toBe("withheld");
    expect(full.world!.airplane.systems.engine.kind).toBe("stopped");

    p.session = pause(crank, "typing");
    expect(frame(p.session, 100_000)).toBe(p.session);
    expect(p.seat).toMatchObject({
      starter: "interrupted", phase: "cold", settings: { controls: { ignition: "run" } },
      checklist: { observed: { rpm: 218 }, revision: 19 },
    });
    expect(p.world.airplane.systems.batteryAh).toBeLessThan(8);
    const checks = p.seat.checklist;
    p.step(1, { kind: "readyStudy" });
    expect(p.seat).toMatchObject({ phase: "ramp", starter: "interrupted" });
    expect(p.seat.checklist).toBe(checks);
    expect(p.world.station.air.tick).toBe(20);
    expect(p.world.station.ground.ledger).toEqual([]);
  });

  it("locks a real ATIS copy, repairs a missing hold and freezes pending transmission and roll during typing", () => {
    const p = new Pilot();
    p.atis();
    const notes = { code: "A", time: "1800Z", wind: "calm", altimeter: "29.92", runway: "27", notice: "birds" };
    p.step(1, { kind: "copy", turn: p.seat.ground.turn, notes, reportId: p.seat.ground.reportId });
    p.call(ask);
    p.call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT.");
    expect(p.seat.ground.journal.at(-1)?.text).toMatch(/read back hold short/);
    const unresolved = p.session;
    p.step(1, parking(false), throttle(0.3));
    expect(p.session.reason).toBe("conflict");
    expect(p.seat.surface.eastM).toBeGreaterThan(-600);
    p.session = unresolved;
    p.call("Hold short of runway 27, N734KT.");
    p.sketch("G1");
    p.accelerate();
    const active = p.run(7, throttle(0.1), p.request(repeat), brake);
    const frozen = pause(active, "typing");
    expect(frozen.world!.station.ground.pending.pilot).toBeTruthy();
    expect(frozen.world!.airplane.manual.brake).toBe(0);
    expect(frozen.world!.track).toBe(active.world!.track);
    expect(frozen.world!.station).toBe(active.world!.station);
    expect(frame(frozen, 100_000)).toBe(frozen);
    expect(submit(frozen, frozen.ticket, throttle(1))).toEqual({ error: "inactive" });
    p.session = frozen;
    p.step();
    expect(p.world.track.tick).toBe(frozen.tick + 1);
    expect(p.world.station.air.tick).toBe(p.world.track.tick);
    expect(p.seat.ground.copies).toMatchObject([{ reportId: 1, notes }]);
    expect(p.seat.settings.controls.throttle).toBe(0.1);
    expect(p.seat.picture?.indications.com).toBe(p.seat.com);
    expect(p.seat.reading.readings.com).toBe(p.seat.com);
  });

  it("measures the nose and tail, interrupts power checks and stops on Bravo", () => {
    const p = new Pilot();
    p.cleared();
    p.accelerate();
    p.cruise(7200);
    expect(p.seat.surface).toMatchObject({ eastM: 860, speedMps: 4 });
    expect(p.seat.events).toEqual(expect.arrayContaining([
      { tick: 3419, kind: "crossing", place: "a18w", eastM: -62, northM: -260, speedMps: 4 },
      { tick: 4061, kind: "tail-clear", place: "a18e", eastM: 66.4, northM: -260, speedMps: 4 },
    ]));
    p.turn();
    p.cruise(424);
    p.stop();
    p.step(1, parking(true));
    expect(p.seat.canRunup).toBe(true);
    p.step(1, { kind: "beginRunup" });
    const saved = p.session;
    const hand = p.run(1, { kind: "runup", action: { kind: "move", stop: "push" } },
      control({ kind: "hold", control: "pitch", value: 0.5 }));
    expect(hand.world!.airplane.manual.pitch).toBe(0.5);
    expect(hand.world!.runup!.travel).toEqual([]);
    p.step(40, throttle(1));
    expect(p.seat.runup!.distanceM).toBeCloseTo(0.8);
    expect(p.seat.runup!.status.power).toBe("Movement");
    p.step(1, { kind: "runup", action: { kind: "parkingBrake", value: true } });
    expect(p.seat.parkingNotice).toMatch(/Stop before/);
    expect(p.session.history.at(-1)).toMatchObject({ kind: "declined", entity: "parkingBrake" });
    expect(p.seat.runup!.status.power).toBe("Movement");
    p.step(1, { kind: "decision", decision: "discontinue" });
    expect(p.seat.runupReview!.incomplete).toBe(true);
    expect(p.session.reason).toBe("conflict");

    p.session = saved;
    for (const check of ["brake", "configuration", "area", "brief"] as const) p.mark(check);
    for (const stop of stops) p.step(1, { kind: "runup", action: { kind: "move", stop } });
    p.mark("controls");
    p.step(1, throttle(0.5));
    expect(p.seat.runup).toMatchObject({ call: "pending", status: { controls: "Verified" } });
    expect(p.seat.runup).not.toHaveProperty("current");
    expect(p.seat.runup).not.toHaveProperty("support");
    p.step(99, { kind: "runup", action: { kind: "defer" } });
    p.mark("power");
    p.step(100, throttle(0));
    p.mark("idle");
    p.step(1, { kind: "decision", decision: "continue" });
    expect(p.seat.runupReview).toMatchObject({ incomplete: false, remaining: [] });
    p.accelerate();
    p.cruise(276);
    p.stop();
    expect(p.seat).toMatchObject({ hold: "b", phase: "hold", ground: { position: "b" } });
    expect(p.seat.events.at(-1)).toMatchObject({ tick: 9403, kind: "hold", place: "b27", speedMps: 0 });
    expect(p.seat.surface.northM).toBeCloseTo(-69.81592654, 7);
    expect(practiceHold(p.world)).toBe("b");
    const feet = p.run(1, throttle(0.3), brake);
    expect(feet.world!.track.aircraft.speedMps).toBe(0);
    expect(practiceHold(feet.world!)).toBeNull();
    expect(practiceHold(pause(feet).world!)).toBeNull();
    expect(frame(resume(pause(feet), 0), stepMs).world!.track.aircraft.speedMps).toBeGreaterThan(0);
  });

  it("lets the aircraft stop before clarification, then requires a new crossing from the hold", () => {
    const p = new Pilot({ kind: "ready", trial: "holdBefore18" });
    p.cleared();
    p.accelerate();
    p.cruise(2525);
    p.stop();
    p.step(1, parking(true));
    expect(p.seat).toMatchObject({ hold: "west", cue: { revision: "G1" }, canWait: false, ground: { position: "between" } });
    expect(p.world.station.ground.ledger).toMatchObject([{ retiredBy: "G2" }, { acknowledged: false, next: 0 }]);
    expect(p.seat.events.at(-1)).toEqual({
      tick: 3404, kind: "stopped", place: "west", eastM: -70, northM: -260, speedMps: 0,
    });
    p.call(repeat);
    p.call(g2);
    expect(p.seat.canWait).toBe(false);
    const unbriefed = p.session;
    p.step(1, { kind: "sketch", turn: p.seat.ground.turn, attempt: reference("G2").slice(0, 1) });
    expect(p.seat.canWait).toBe(false);
    p.sketch("G1"); // A wrong stop is still a choice. Compare only in review.
    expect(p.seat.canWait).toBe(true);
    expect(compareBrief(p.seat.briefs.at(-1)!).kind).toBe("difference");
    p.session = unbriefed;
    p.sketch("G2");
    expect(p.seat.canWait).toBe(true);
    expect(practiceHold(p.world)).toBe("west");
    expect(p.world.station.ground.ledger.at(-1)).toMatchObject({ acknowledged: true, next: 1 });
    const point = checkpoint(p.session)!;
    const stale = p.session.ticket;
    const atHold = p.session;
    for (const park of [false, true]) {
      for (const power of [0, 0.1, 0.3, 0.8, 1]) {
        const held = p.run(1, parking(park), throttle(power), brake);
        const released = pause(held);
        const next = frame(resume(released, 0), stepMs);
        const stationary = !held.world!.track.aircraft.speedMps && !next.world!.track.aircraft.speedMps;
        expect(practiceHold(held.world!)).toBe(stationary ? "west" : null);
        expect(practiceHold(released.world!)).toBe(stationary ? "west" : null);
        expect(released.world!.airplane.systems.controls.throttle).toBe(power);
        expect(released.world!.airplane.manual.parkingBrake).toBe(park);
      }
    }
    // Repeated small rolls bring the movement log to its separate cap
    // while session history still fits. Keep the count and deny a retry.
    p.step(1, parking(false));
    for (let i = 0; i < 255; i++) {
      p.step(1, throttle(0.2));
      p.step(1, throttle(0));
    }
    expect(p.seat.omittedEvents).toBe(1);
    expect(p.seat.events).toHaveLength(256);
    expect(p.session.truncated).toBe(0);
    expect(practiceHold(p.world)).toBeNull();
    p.session = atHold;
    p.step(320, { kind: "com", action: { kind: "volume", volume: 0 } }, { kind: "wait" });
    expect(p.world.station.ground.ledger.at(-1)?.delivery).toBe("missed");
    expect(p.seat).toMatchObject({ canWait: true, waiting: false, cue: { revision: "G2" } });
    expect(practiceHold(p.world)).toBeNull();
    p.step(61, { kind: "com", action: { kind: "volume", volume: 70 } }, { kind: "wait" });
    expect(p.seat.cue?.revision).toBe("G2");
    expect(p.world.station.ground.ledger).toHaveLength(3);
    p.call(repeat);
    expect(p.seat.cue?.revision).toBe("G3");
    expect(p.world.station.ground.ledger.at(-1)?.acknowledged).toBe(false);
    p.session = atHold;
    p.step(126, parking(false), throttle(0.3));
    expect(p.seat.events.at(-1)?.kind).toBe("reached");
    p.step();
    expect(p.seat.events.at(-1)).toMatchObject({ kind: "incursion", place: "a18w", speedMps: 2.54 });
    expect(p.session.reason).toBe("conflict");

    p.session = fork(p.session, point)!;
    expect(p.session.parent).toEqual({ branch: 0, tick: 3650 });
    expect(submit(resume(p.session, 0), stale, { kind: "wait" })).toEqual({ error: "stale" });
    expect(p.seat.surface).toMatchObject({ eastM: -70, speedMps: 0 });
    p.step(60, { kind: "wait" });
    expect(p.seat.waiting).toBe(true);
    const due = p.session;
    p.step(1, parking(false), throttle(0.3));
    expect(p.seat.waiting).toBe(false);
    expect(p.world.station.ground.ledger).toHaveLength(2);
    p.session = due;
    p.step(1, p.request(repeat));
    expect(p.seat.waiting).toBe(false);
    expect(p.world.station.ground.ledger).toHaveLength(2);
    p.session = due;
    p.step();
    expect(p.seat.cue?.revision).toBe("G2");
    expect(practiceHold(p.world)).toBeNull();
    expect(p.world.station.ground.ledger.at(-1)).toMatchObject({
      instruction: { revision: "G3" }, delivery: "pending", acknowledged: false,
    });
    p.step(240);
    p.call(g3);
    p.sketch("G3");
    expect(p.seat.briefs.map(compareBrief).map(b => b.kind)).toEqual(["match", "match", "match"]);
    p.accelerate();
    p.cruise(600);
    expect(p.seat.events.filter(e => e.kind === "crossing")).toHaveLength(1);
    expect(p.world.station.ground.ledger.map(r => r.next)).toEqual([0, 1, 1]);
    expect(p.seat.events.at(-1)).toMatchObject({ kind: "reached", place: "clear" });
  });

  it("ends a separate amended branch at Charlie, without joining Bravo or inventing another leg", () => {
    const p = new Pilot({ kind: "ready", trial: "charlieStop" });
    p.cleared();
    p.accelerate();
    p.cruise(3400);
    p.stop();
    p.step(1, parking(true));
    p.step(175);
    p.call(charlie);
    p.sketch("charlieStop");
    p.accelerate();
    p.cruise(750);
    p.stop();
    p.step(1, parking(true));
    expect(p.seat.surface.eastM).toBe(280);
    p.call("Ground, N734KT Alpha at Charlie, request progressive taxi.");
    expect(p.seat.ground.journal.at(-1)?.text).toContain("turn left on Charlie");
    // Keep turning as the pilot changes throttle. Pausing would release
    // steering before the radial distance reaches a quarter circle.
    const arc = p.run(200, parking(false), throttle(0.3), { kind: "turn", active: true });
    expect(arc.world!.turning).toBe(true);
    let active: typeof arc = submit(arc, arc.ticket, throttle(0.1)).session!;
    for (let i = 201; i <= 258; i++) active = frame(active, i * stepMs);
    expect(active.world!.turning).toBe(false);
    p.session = pause(active);
    p.cruise(825);
    p.stop();
    expect(p.seat).toMatchObject({ hold: "c", phase: "hold", ground: { position: "c" }, canRunup: false });
    expect(p.seat.surface.eastM).toBeCloseTo(300, 8);
    expect(p.seat.events.at(-1)).toMatchObject({ kind: "hold", place: "c27" });
    expect(p.seat.briefs.map(b => b.revision)).toEqual(["G1", "charlieStop"]);
    expect(practiceHold(p.world)).toBeNull();
  });
});

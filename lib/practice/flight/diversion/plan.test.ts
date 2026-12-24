import { beforeAll, expect, it } from "vitest";
import { prepareScenario } from "../../scenarios";
import { arrivalAuthority, changeArrival } from "../arrivalRadio";
import { startHome, startHomeBravo } from "../homePhase";
import type { InboundCommand } from "../inboundPhase";
import { advance } from "../inboundPhase/step";
import { position } from "../inboundPhase/geometry";
import { Pilot, words } from "../inboundPhase/replay";
import { checkpoint, fork, frame, pause, resume, stepMs, submit } from "../session";
import { changingPlan, comparePlan, observePlan, practicePlan, type Command, type DiversionSession } from ".";
import { station } from "./boundary";
import { exercise, schedule, utc } from "./lesson";

const request = { kind: "requestUpdate" } as const;
const tune: Command[] = [
  { kind: "com", action: { kind: "standby", com: 1, value: "124.600" } },
  { kind: "com", action: { kind: "transfer", com: 1 } },
  { kind: "com", action: { kind: "monitor", com: 1, on: true } },
];
const mute: Command = { kind: "com", action: { kind: "volume", volume: 0 } };

// Reuse only SEC-070's synthetic pilot inputs. The new session supplies
// every receipt, turn, controller response and position independently.
class Script extends Pilot {
  readonly inputs = new Map<number, InboundCommand[]>();
  override input(...commands: InboundCommand[]) {
    if (commands.length) this.inputs.set(this.tick, commands);
    super.input(...commands);
  }
}

class Trial {
  constructor(public session: DiversionSession) {}
  get world() { return this.session.world!; }
  get tick() { return this.session.tick; }
  get radio() { return station(this.world.flight)!; }
  get view() { return observePlan(this.world); }
  get inbound() { return this.world.flight.previous.inbound!; }
  get review() { return comparePlan(this.world); }

  run(n: number, ...commands: Command[]) {
    if (this.session.status === "paused") this.session = resume(this.session, 0);
    for (const c of commands) {
      const command = c.kind === "call" ? this.say(c.text) : c;
      const result = submit(this.session, this.session.ticket, command);
      if (!result.session) throw new Error("Rejected command at " + this.tick);
      this.session = result.session;
    }
    for (let i = 0; i < n && this.session.status === "running"; i++) {
      this.session = frame(this.session, this.session.anchor / 1000 + stepMs);
    }
  }
  replay(s: Script, to: number) {
    for (const [tick, commands] of s.inputs) {
      if (tick < this.tick || tick >= to) continue;
      this.run(tick - this.tick);
      this.run(1, ...commands);
      if (commands[0]?.kind === "continue") this.session = pause(this.session);
    }
    this.run(to - this.tick);
    expect(this.tick).toBe(to);
  }
  until(done: () => boolean) {
    for (let i = 0; i < 9000; i++) {
      if (done()) return;
      if (this.session.status !== "running") break;
      this.run(1);
    }
    throw new Error("Expected observation missing at " + this.tick);
  }
  say(text: string): Command { return { kind: "call", turn: this.view.seat.ground.turn, text }; }
  call(text: string, ...controls: Command[]) {
    this.run(1, ...controls, this.say(text));
    this.until(() => !this.inbound.radio.tower.pending.tower && !this.inbound.radio.tower.pending.pilot);
  }
  plan() {
    this.run(1, { kind: "return", text: "Review before joining." });
    this.session = pause(this.session);
  }
  begin() {
    this.run(1, { kind: "inbound", trial: "normal" });
    this.session = pause(this.session);
    this.run(1, { kind: "guide", leg: "quarry" });
  }
  downwind() {
    this.until(() => !!this.inbound.quarry);
    this.call(words.inbound + " with information Bravo.");
    this.call(words.entry, { kind: "guide", leg: "join" });
    this.until(() => position(this.inbound.pattern).point === "midpoint");
    this.call(words.midpoint);
    this.call(words.unseen);
    this.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
  }
  final() {
    this.until(() => this.inbound.pattern.route.leg === "base");
    this.run(1, { kind: "guide", leg: "final" });
    this.until(() => this.inbound.pattern.route.leg === "final");
    this.run(1);
    this.until(() => !this.inbound.radio.tower.pending.tower);
    this.call(words.land, { kind: "guide", leg: "flare" });
    expect(arrivalAuthority(this.inbound.radio.tower)).toBe(true);
  }
}

let script: Script;
let climb: DiversionSession;
let bridge: DiversionSession;
beforeAll(() => {
  script = new Script();
  script.depart();
  script.exercise();
  const flight = new Trial(changingPlan(startHomeBravo("change")));
  flight.replay(script, 15862);
  climb = flight.session;
  flight.replay(script, 17422);
  bridge = flight.session;
}, 120_000);

it("leaves the clock unarmed on the West ramp even after three minutes", () => {
  const f = new Trial(changingPlan(startHome("west", { kind: "ready", trial: "holdBefore18" })));
  f.run(3601, request);
  expect(f.tick).toBe(3601);
  expect(f.view.stage).toBe("ramp");
  expect(f.world).toMatchObject({ issue: null, schedule: null, requests: [], choices: [], held: false });
  expect(f.review.record.releaseAt).toBeNull();
  expect(JSON.stringify(f.view)).not.toContain("closes at");
}, 30_000);

it("anchors one change to actual liftoff and keeps the same 10 SM calm geometry", () => {
  expect(prepareScenario(exercise)).toEqual(exercise);
  const f = new Trial(climb);
  expect(f.world.schedule).toMatchObject({
    releaseAt: 12862, closesAt: 37200, update: { tick: 16462, report: { code: "B", time: "1813Z" } },
  });
  expect(utc(37199)).toBe("1830Z");
  expect(utc(37200)).toBe("1831Z");
  expect(schedule(12862 + 1200).closesAt).toBe(38400);
  expect(practicePlan(f.world)).toBe("the outbound check");
  const first = f.radio.weather;
  f.run(1, ...tune);
  f.replay(script, 16461);
  const old = f.radio.pending.atis!;
  expect(old.report).toBe(first);
  f.run(1);
  expect(f.radio.pending.atis).toBe(old);
  expect(f.radio.weather).toMatchObject({ ...first, revision: 2, code: "B", time: "1813Z", notice: expect.stringContaining("1831Z") });
  expect(f.world.schedule!.update.view).toEqual({ kind: "daylight", rangeM: 16093.44, ceilingFtMsl: null });
  f.run(60);
  expect(f.radio.heard).toEqual({ id: old.id, report: first });
  expect(JSON.stringify(f.view)).not.toContain("1831Z");
  f.replay(script, 17422);
  expect(f.radio.heard?.report.code).toBe("B");
  const trajectory = (s: DiversionSession) => s.world!.flight.previous.previous.outbound!;
  expect(trajectory(f.session).traffic).toEqual(trajectory(bridge).traffic);
  expect(trajectory(f.session).plane.vehicle.sample.systems).toEqual(trajectory(bridge).plane.vehicle.sample.systems);
});

it("carries an already planned return across the issue without rewriting its evidence", () => {
  const f = new Trial(climb);
  f.run(1, ...tune);
  f.plan();
  f.begin();
  f.run(1200);
  expect(f.inbound.pattern.flight.weather.report).toBe(f.radio.weather);
  expect(f.review.arrival!.information.changed).toBe(16462);
  expect(f.radio.heard?.report.code).toBe("B");
  expect(f.review.record.choices.map(c => c.report?.text)).toEqual([
    expect.stringContaining("Alfa"), expect.stringContaining("Alfa"),
  ]);
  expect(JSON.stringify(f.view.seat.picture)).not.toContain("1831Z");
});

it("cannot read a muted or clipped advisory through request status, copy labels or the renderer", () => {
  const f = new Trial(bridge);
  const old = f.radio.copies;
  f.run(1, request, request);
  expect(f.world.requests).toHaveLength(1);
  f.run(17759 - f.tick);
  expect(f.view.request?.result).toBeUndefined();
  f.run(1);
  expect(f.view.request?.result).toBeNull();
  expect(JSON.stringify(f.view)).not.toContain("1831Z");
  f.run(130, ...tune, request);
  f.run(110, mute);
  expect(f.view.request?.result).toMatchObject({ partial: true, text: expect.stringContaining("…") });
  expect(f.radio.heard?.report.code).toBe("A");
  expect(f.radio.copies).toBe(old);
  expect(JSON.stringify(f.view)).not.toContain("1831Z");
  f.plan();
  const first = f.review.record.choices[0];
  expect(first).toMatchObject({ tick: 18000, choice: "return", fragment: { partial: true }, copy: old.at(-1) });
  expect(first.report?.text).toContain("Alfa");
  f.run(1, { kind: "inbound", trial: "amended" });
  expect(f.inbound).toBeNull();
  f.begin();
  f.run(260, { kind: "com", action: { kind: "volume", volume: 1 } });
  expect(f.radio.heard?.report.code).toBe("A"); // Unmuted mid-cycle.
  f.run(220);
  expect(f.radio.heard?.report.code).toBe("B");
  expect(f.review.record.choices[0]).toEqual(first);
  expect(f.review.arrival!.information.currentCopy).toBeNull();
});

it("records the last evidence before a choice even with the final word due that tick", () => {
  const f = new Trial(bridge);
  f.run(17751 - f.tick, request, ...tune);
  f.run(1, { kind: "skip" });
  expect(f.radio.heard?.report.code).toBe("B");
  f.run(8);
  expect(f.view.request?.result?.text).toContain("closes at 1831Z");
  const copy = { code: "B", time: "", runway: "27", altimeter: "", wind: "", notice: "1831" };
  f.run(1, { kind: "copy", turn: f.view.seat.ground.turn, notes: copy, reportId: f.radio.heard!.id });
  f.plan();
  const [skip, plan] = f.review.record.choices;
  expect(skip.report?.text).toContain("Alfa");
  expect(plan.report?.text).toContain("1831Z");
  expect(plan.copy?.notes).toEqual(copy);
  expect(f.radio.copies[0]).toEqual(bridge.world!.flight.previous.previous.outbound!.radio.ground.copies[0]);
  f.begin();
  expect(f.review.arrival!.information).toMatchObject({ changed: 16462, currentHeard: 17752, currentCopy: 17761 });
  f.until(() => !!f.inbound.quarry);
  f.call(words.inbound + " with information Alfa.");
  expect(f.view.seat.captions.at(-1)?.text).toContain("verify current airport information");
  expect(f.inbound.radio.tower.phase).toBe("inbound");
}, 30_000);

it("keeps receiving on the selected radio after the last request slot", () => {
  const f = new Trial(bridge);
  for (let i = 0; i < 24; i++) {
    f.run(1, request);
    const slot = f.world.requests[i];
    expect(slot.end - slot.tick + 1).toBeLessThanOrEqual(480);
    f.run(slot.end - f.tick);
    expect(f.view.request?.result).toBeNull();
  }
  const requests = f.world.requests;
  expect(f.view.full).toBe(true);
  expect(JSON.stringify(f.view)).not.toContain("1831Z");
  f.run(480, request, ...tune);
  expect(f.world.requests).toBe(requests);
  expect(f.radio.heard?.report.code).toBe("B");
  f.plan();
  expect(f.review.record.choices[0]?.report?.text).toContain("1831Z");
}, 30_000);

it("will not treat a guessed Bravo as receiving the change", () => {
  const f = new Trial(bridge);
  f.plan();
  f.begin();
  f.until(() => !!f.inbound.quarry);
  expect(f.radio.heard?.report.code).toBe("A");
  f.call(words.inbound + " with information Bravo.");
  expect(f.view.seat.captions.at(-1)?.text).toContain("verify current airport information");
  expect(f.inbound.radio.tower.phase).toBe("inbound");
  expect(f.review.arrival!.information).toMatchObject({ acknowledged: null, currentHeard: null });
  expect(JSON.stringify(f.view)).not.toContain("1831Z");
}, 30_000);

function returnAfter(wait: number) {
  const f = new Trial(bridge);
  f.run(wait + 1, ...tune, request);
  f.plan();
  f.begin();
  f.downwind();
  f.final();
  return f;
}

it("compares an early landing to a delayed airwork return from the same checkpoint", () => {
  const point = checkpoint(climb)!;
  const f = returnAfter(0);
  f.run(1, { kind: "finish", exit: "E" });
  f.until(() => !!f.world.flight.home?.exit);
  const before = f.review.record;
  expect(before).toMatchObject({ touchdown: 31052, cleared: 32830, held: false, closedAt: null });
  f.run(6000);
  expect(f.tick).toBe(37199);
  expect(f.world.held).toBe(true);
  expect(f.review.record.cleared).toBe(32830);
  const retry = new Trial(fork(f.session, point)!);
  expect(retry.world.issue).toBeNull();
  expect(retry.world.requests).toEqual([]);
  expect(submit(resume(retry.session, 0), f.session.ticket, request).session).toBeFalsy();
  retry.run(1, ...tune);
  retry.replay(script, script.tick);
  retry.plan();
  retry.begin();
  retry.downwind();
  retry.run(5000);
  expect(retry.tick).toBe(37199);
  expect(retry.review.record).toMatchObject({ touchdown: null, cleared: null, closedAt: 37200 });
  expect(retry.review.record.choices.map(c => c.choice)).toEqual(["beginClimb", "return", "inbound"]);
  expect(retry.review.record.choices[0].report?.text).toContain("1831Z");
  expect(retry.review.arrival!.permissions.some(p => p.state === "issued")).toBe(false);
  expect(before.cleared).toBe(32830);
}, 60_000);

it("freezes actual rollout short of tail clearance without claiming that the aircraft stopped", () => {
  const f = returnAfter(3000);
  f.run(6000, { kind: "finish", exit: "E" });
  expect(f.review.record).toMatchObject({ touchdown: 36222, cleared: null, held: true });
  expect(f.review.home!.surface.speedMps).toBeGreaterThan(0);
  expect(f.review.home!.tick).toBe(37199);
  expect(f.world.flight.home!.traffic.targets.tick).toBe(37199);
  expect(resume(f.session, 0)).toBe(f.session);
}, 45_000);

it("retires an acknowledged landing clearance on short final and never transmits a fictitious go-around", () => {
  const f = returnAfter(3600);
  f.run(37198 - f.tick);
  expect(arrivalAuthority(f.inbound.radio.tower)).toBe(true);
  const journal = f.inbound.radio.tower.journal;
  f.run(1);
  expect(f.review.record).toMatchObject({ touchdown: null, cleared: null, closedAt: 37200 });
  expect(f.inbound.pattern.permission).toBe("closed");
  expect(f.inbound.pattern.flight.tick).toBe(f.tick);
  expect(f.inbound.traffic.targets.tick).toBe(f.tick);
  const tower = f.inbound.radio.tower;
  expect(tower.journal).toEqual(journal);
  expect(arrivalAuthority(tower)).toBe(false);
  expect(changeArrival(tower, { kind: "land", current: tower.instruction!, aircraft: "N734KT", runway: "27" }, 37200)).toBe(tower);
  expect(resume(f.session, 0)).toBe(f.session);
  expect(f.session.model!.change(f.world, { source: "step" }, 37200, () => 0)).toEqual({ world: f.world, suspend: true });
}, 45_000);

it("blocks a new clearance due exactly on the closure boundary", () => {
  const f = new Trial(bridge);
  f.run(4429, ...tune, request);
  f.plan();
  f.begin();
  f.downwind();
  f.until(() => f.inbound.pattern.route.leg === "base");
  f.run(37198 - f.tick, { kind: "guide", leg: "final" });
  // Control comparison on the identical measured approach without the
  // boundary. Final becomes visible to Tower on the NEXT interval.
  const last = advance(f.inbound, 37199);
  expect(last.pattern.route.final?.tick).toBe(37199);
  const baseline = advance(last, 37200);
  expect(baseline.radio.tower.phase).toBe("land");
  expect(baseline.radio.tower.pending.tower?.tick).toBe(37200);
  f.run(2);
  expect(f.session.reason).toBe("conflict");
  expect(f.tick).toBe(37199);
  expect(f.inbound.radio.tower.pending.tower).toBeNull();
  expect(f.inbound.radio.tower.phase).toBe("continue");
  expect(f.inbound.radio.tower.journal).toEqual(last.radio.tower.journal);
  expect(f.review.arrival!.permissions.some(row => row.state === "issued")).toBe(false);
}, 45_000);

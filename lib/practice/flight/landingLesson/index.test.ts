import { beforeAll, expect, it } from "vitest";
import { shutdownChecks } from "../parking/shutdown";
import { pause } from "../session";
import { practiceLesson, startLesson } from ".";
import { flyCircuit, flyDeparture, flyHome } from "./air.witness";
import { stand } from "./checks";
import { defaultObjective } from "./focus";
import { flyWest, LessonPilot, measured } from "./replay";
import { observeLesson, reviewLesson } from "./view";

let west: () => LessonPilot;
beforeAll(() => {
  const p = flyWest();
  expect(p.tick).toBe(21085);
  expect(p.alder.home?.aircraft.systems.fuelL).toBeCloseTo(67.48992674, 6);
  expect(practiceLesson(p.current)).toBe("West after arrival");
  west = p.point();
}, 60000);

it("refuses a broken setup and keeps an early turnaround out of the flight record", () => {
  const setup = { brief: "", objective: defaultObjective, interrupt: false };
  expect(() => startLesson("bad", { ...setup, objective: { ...defaultObjective, workload: "x".repeat(241) } })).toThrow();
  expect(() => startLesson("bad", { ...setup, brief: "x".repeat(601) })).toThrow();
  const p = new LessonPilot();
  expect(observeLesson(p.current).station).not.toHaveProperty("world");
  p.choose("home");
  expect(p.current.history).toHaveLength(0);
  expect(p.transit.plane.vehicle.mode).toBe("air");
  expect(p.tick).toBe(1);
  expect(p.current.notice).toBeNull();
  const review = reviewLesson(p.current);
  expect(review.last.kind).toBe("route");
  expect(review.stages).toHaveLength(0);
});

it("requires both the pilot's choice and revised plan, with no new authority from a page change", () => {
  const p = west();
  p.decide({ kind: "continueFromWest", plan: { route: "pattern", reason: "Same runway", next: " " } });
  expect(p.current.notice).toContain("arrival plan");
  const old = p.current.entered;
  const home = p.alder.home!;
  const prior = reviewLesson(p.current);
  expect(prior.last.kind === "route" && prior.last.record.home?.end).toBe("unresolved");
  p.queue({ entered: old, station: "lesson", command: { kind: "continueFromWest",
    plan: { route: "pattern", reason: "Compare", next: "Recheck" } } });
  p.queue({ entered: old, station: "route", command: { kind: "shutdown", action: { kind: "switch", control: "mixture" } } });
  p.act(1);
  if (p.active.kind !== "taxi") throw new Error(p.current.notice ?? "No taxi");
  const { ramp } = p.active.world;
  expect(p.tick).toBe(home.aircraft.tick + 1);
  expect(ramp.track.aircraft.eastM).toBe(home.aircraft.surface.eastM);
  expect(ramp.airplane.systems.controls).toEqual(home.aircraft.systems.controls);
  expect(ramp.airplane.systems.flapsDeg).toBe(20);
  expect(ramp.airplane.manual.trim).toBe(home.aircraft.trim);
  expect(ramp.airplane.systems.fuelL).toBeCloseTo(home.aircraft.systems.fuelL - 6 / 72000, 10);
  expect(ramp.station.ground.ledger.some(row => row.instruction.scope === "movement")).toBe(false);
  const next = reviewLesson(p.current).stages[0];
  expect(next.kind === "route" && next.record.home?.end).toBe("continued");
  p.queue({ entered: old, station: "taxi", command: { kind: "turn", active: true } });
  p.act(1);
  expect(p.current.notice).toBeNull();
  p.decide({ kind: "callTower" });
  expect(p.current.notice).toContain("Bravo");
  expect(p.current.history).toHaveLength(1);
});

it("freezes only the checks after a successful observation and reopens a changed mark", () => {
  const p = west();
  const mark = () => ({ kind: "check", index: 0, revision: stand(p.active)!.sheet.revision } as const);
  p.checks(mark());
  expect(p.current.checks.event).toBeNull();
  p.checks({ kind: "switch", control: "parkingBrake" });
  const before = measured(p.active).systems.fuelL;
  p.checks(mark(), { kind: "resume" });
  expect(p.current.checks.event).toEqual({ tick: p.tick, verified: "Brake", resumed: null, next: null });
  expect(stand(p.active)?.sheet.interrupted).toBe(true);
  p.checks({ kind: "switch", control: "parkingBrake" });
  p.checks({ kind: "switch", control: "parkingBrake" });
  p.decide({ kind: "interrupt", enabled: false });
  expect(p.current.checks.enabled).toBe(true);
  p.checks({ kind: "resume" });
  expect(p.current.checks.event).toMatchObject({ resumed: p.tick, next: "Brake" });
  expect(shutdownChecks(stand(p.active)!)[0].state).toBe("Recheck");
  p.checks(mark());
  expect(shutdownChecks(stand(p.active)!)[0].state).toBe("Verified");
  expect(stand(p.active)?.sheet.interrupted).toBe(false);
  expect(measured(p.active).systems.fuelL).toBeLessThan(before);
  p.choose("home");
  expect(p.active.kind).toBe("route");
  expect(p.current.notice).toContain("before end checks");
  expect(reviewLesson(p.current).stages).toHaveLength(0);
});

const brake = { kind: "switch", control: "parkingBrake" } as const;
const battery = { kind: "switch", control: "battery" } as const;
const resume = { kind: "resume" } as const;

function brakeCheck(p: LessonPilot) {
  return { kind: "check", index: 0, revision: stand(p.active)!.sheet.revision } as const;
}

it("records the committed open group after a concurrent switch and resume, in either order", () => {
  for (const actions of [[brake, resume], [resume, brake], [brake, brake, resume], [battery, resume], [resume]]) {
    const p = west();
    p.checks(brake);
    p.checks(brakeCheck(p));
    expect(stand(p.active)?.sheet.interrupted).toBe(true);
    p.checks(...actions);
    const snapshot = stand(p.active)!;
    expect(snapshot.sheet.interrupted).toBe(false);
    const first = actions.some(action => action === brake) ? "Brake" : "Engine";
    expect(shutdownChecks(snapshot).find(row => row.state !== "Verified")?.title).toBe(first);
    expect(p.current.checks.event).toMatchObject({ verified: "Brake", resumed: p.tick, next: first });
    expect(snapshot.aircraft.tick).toBe(21088);
    expect(p.session.history.filter(e => e.kind === "question")).toHaveLength(1);
  }
});

it("asks once after a verified sample, even if a prior same-tick claim was invalidated", () => {
  for (const order of ["before", "after", "back"]) {
    const p = west();
    p.checks(brake);
    const mark = brakeCheck(p);
    if (order === "before") p.checks(brake, mark);
    else if (order === "after") p.checks(mark, brake);
    else p.checks(brake, mark, brake);
    expect(shutdownChecks(stand(p.active)!)[0].state).toBe(order === "back" ? "Recheck" : "Mismatch");
    expect(stand(p.active)?.sheet.interrupted).toBe(false);
    expect(p.current.checks.event).toBeNull();
    expect(p.session.history.some(e => e.kind === "question")).toBe(false);
    if (order !== "back") p.checks(brake);
    p.checks(brakeCheck(p), battery, resume);
    expect(stand(p.active)?.sheet.interrupted).toBe(true);
    expect(p.current.checks.event).toEqual({ tick: p.tick, verified: "Brake", resumed: null, next: null });
    expect(p.session.history.filter(e => e.kind === "question")).toHaveLength(1);
  }
});

it("treats a same-step battery cycle as an electrical recheck, even with avionics still off", () => {
  const p = west();
  p.checks(battery, { kind: "switch", control: "alternator" }, { kind: "switch", control: "avionics" });
  const electrical = () => ({ kind: "check", index: 2, revision: stand(p.active)!.sheet.revision } as const);
  p.checks(battery, electrical(), battery);
  expect(shutdownChecks(stand(p.active)!)[2].state).toBe("Recheck");
  expect(p.current.checks.event).toBeNull();
  p.checks(electrical());
  expect(p.current.checks.event?.verified).toBe("Electrical");
  expect(stand(p.active)?.sheet.interrupted).toBe(true);
});

it("repeats from the same stand with just the interruption changed", () => {
  const first = west(), other = west();
  other.decide({ kind: "interrupt", enabled: false });
  first.act(1);
  for (const p of [first, other]) {
    p.checks({ kind: "switch", control: "parkingBrake" });
    p.checks({ kind: "check", index: 0, revision: stand(p.active)!.sheet.revision });
  }
  expect(stand(first.active)?.sheet.interrupted).toBe(true);
  expect(stand(other.active)?.sheet.interrupted).toBe(false);
  expect(measured(other.active)).toEqual(measured(first.active));
  expect(first.session.history.filter(e => e.kind === "question")).toHaveLength(1);
  expect(other.session.history.filter(e => e.kind === "question")).toHaveLength(0);
  first.session = pause(first.session);
  expect(first.session.reason).toBe("manual");
});

it("takes a fresh crossing, pad check and Tower handoff, with no automatic takeoff", () => {
  const p = west();
  p.choose("home");
  p.taxi();
  expect(p.tick).toBe(30307);
  expect(measured(p.active).systems.fuelL).toBeCloseTo(66.3959934, 6);
  p.decide({ kind: "callTower" });
  const station = observeLesson(p.current).station;
  if (station.kind !== "depart") throw new Error(p.current.notice ?? "Missing departure");
  expect(station.view.stage).toBe("hold");
  expect(station.plan.route).toBe("home");
  expect(station.view.seat.surface?.speedMps).toBe(0);
  p.decide({ kind: "beginHomeward" });
  expect(p.current.notice).toBeTruthy();
  expect(p.active.kind).toBe("depart");
  p.act(20);
  expect(p.current.history).toHaveLength(2);
}, 30000);

it.each(["pattern", "home"] as const)("carries a single trainer from West via %s to Lake shutdown", next => {
  const p = west();
  const pilot = p.flight();
  const toBravo = (route: typeof next) => {
    p.choose(route);
    p.taxi();
    p.decide({ kind: "callTower" });
    flyDeparture(pilot);
  };
  if (next === "pattern") {
    toBravo("pattern");
    p.decide({ kind: "joinPattern" });
    flyCircuit(pilot, { goAround: true });
    expect(p.tick).toBe(53719);
    expect(practiceLesson(p.current)).toBe("West after the circuit");
    const repeated = p.point()();
    repeated.choose("pattern");
    expect(repeated.current.notice).toContain("one extra circuit");
    expect(repeated.active.kind).toBe("circuit");
    expect(stand(repeated.active)?.aircraft).toMatchObject({ tick: repeated.tick });
  }
  toBravo("home");
  p.decide({ kind: "beginHomeward" });
  const bridge = observeLesson(p.current).station;
  expect(bridge.kind === "route" && bridge.homeward && bridge.view.stage === "transit").toBe(true);
  expect(practiceLesson(p.current)).toBeNull();
  flyHome(pilot);
  expect(practiceLesson(p.current)).toBe("the Lake apron");
  const circuit = next === "pattern";
  expect(p.tick).toBe(circuit ? 101084 : 68450);
  if (circuit) expect(measured(p.active).systems.fuelL).toBeCloseTo(49.4155893, 5);
  const { comparison, stages } = reviewLesson(p.current);
  expect(comparison.truncated).toBe(false);
  expect(stages.map(s => s.kind)).toEqual(circuit
    ? ["route", "taxi", "depart", "circuit", "taxi", "depart"] : ["route", "taxi", "depart"]);
  expect(comparison.visits.map(v => v.destination)).toEqual(circuit ? ["alder", "alder", "copper"] : ["alder", "copper"]);
  for (const visit of comparison.visits) {
    const last = visit.approaches.at(-1);
    expect(last?.end).toBe("contact");
    expect(last?.samples).toHaveLength(3);
    expect(last?.contactAt).toBeGreaterThan(last!.samples[2].tick);
    expect(last?.contactAt).toBeLessThan(visit.turn?.tick ?? p.tick);
    expect(last?.changeDeg).not.toBeNull();
  }
  if (circuit) {
    const { approaches } = comparison.visits[1];
    expect(approaches).toHaveLength(2);
    expect(approaches[0]).toMatchObject({ goAround: 38813 });
    expect(approaches[0].contactAt).toBeUndefined();
    expect(approaches[0].samples.length).toBeLessThan(3);
    expect(approaches[0].changeDeg).toBeNull();
  }
  const quiet = p.point()();
  quiet.decide({ kind: "interrupt", enabled: false });
  p.act(1);
  for (const pilot of [quiet, p]) pilot.shutdown();
  expect(quiet.copper.end).toBe("secured");
  expect(p.current.checks.event).toMatchObject({ verified: "Brake", resumed: null });
  expect(stand(p.active)?.sheet.interrupted).toBe(true);
  const changed = p.point()();
  changed.checks(brake, resume, brake);
  expect(changed.current.checks.event?.next).toBe("Brake");
  expect(shutdownChecks(stand(changed.active)!)[0].state).toBe("Recheck");
  expect(changed.copper.end).not.toBe("secured");
  p.checks({ kind: "resume" });
  for (const index of [1, 2]) {
    p.checks({ kind: "check", index, revision: stand(p.active)!.sheet.revision });
  }
  expect(p.copper.end).toBe("secured");
  expect(practiceLesson(p.current)).toBeNull();
  expect(p.current.checks.event?.next).toBeTruthy();
  expect(p.tick - quiet.tick).toBe(3);
  expect(reviewLesson(p.current).comparison).toEqual(comparison);
}, 120000);

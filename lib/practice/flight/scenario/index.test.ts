import { describe, expect, it, vi } from "vitest";
import { field, localLesson, trainer, type Link, type LinkId, type Place, type Point } from "../fixtures/localLesson";
import { checkpoint, createSession, fork, parked, step, stepMs } from "../session";
import { loadScenario } from "./index";
import type { Manifest } from "./schema";

const copy = (): Manifest => JSON.parse(JSON.stringify(localLesson));
function load() {
  const result = loadScenario(copy());
  if (!result.ok) throw Error(result.path + " " + result.diagnostic);
  return result;
}

it("opens the same paused, unassigned West ramp fixture as the clock, offline", () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No network"));
  try {
    const input = copy();
    const { lesson } = load();
    expect(loadScenario(input)).toEqual(load());
    expect(lesson).toMatchObject({
      scenario: parked.scenario, revision: parked.revision, seed: parked.seed,
      content: parked.content, contentRevision: parked.contentRevision,
      start: { callsign: parked.world.callsign, paused: true, tick: 0, speedMps: 0,
        transmitter: 1, parkingBrake: true, authority: null, configuration: "ready" },
      services: { ground: { channelKHz: parked.world.channelKHz, station: parked.world.station } },
      traffic: [{ callsign: parked.world.otherCallsign }],
    });
    expect(field.points[lesson.start.place]).toEqual([-600, -260]);
    expect(trainer.ready).toMatchObject({ fuelL: 79.89833, engineRpm: 750, busV: 28 });
    expect(fetch).not.toHaveBeenCalled();
  } finally { fetch.mockRestore(); }
});

it("detaches caller data and keeps the small render fixtures immutable at runtime", () => {
  const source = copy();
  const result = loadScenario(source);
  if (!result.ok) throw Error(result.diagnostic);
  source.routes.echo.length = 0;
  expect(result.lesson.routes.echo).toHaveLength(5);
  for (const value of [localLesson.ground.instructions, result.lesson.routes.echo, field.links.c1.turns[0][0], trainer.eye]) {
    expect(Object.isFrozen(value)).toBe(true);
  }
});

function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

// Measure straight spans and quarter circles independently of the route validator.
function trace(ids: readonly LinkId[]) {
  let length = 0;
  const points: Place[] = [field.links[ids[0]].from];
  for (const id of ids) {
    const link: Link = field.links[id];
    expect(link.from).toBe(points.at(-1));
    let cursor: Point = field.points[link.from];
    for (const [entry, center, exit] of link.turns) {
      expect(distance(entry, center)).toBe(20);
      expect(distance(exit, center)).toBe(20);
      expect(distance(entry, exit)).toBeCloseTo(Math.sqrt(800));
      length += distance(cursor, entry) + 10 * Math.PI;
      cursor = exit;
    }
    length += distance(cursor, field.points[link.to]);
    points.push(link.to);
  }
  return { points, length };
}

it("connects the outbound flight and both return paths independently through parking", () => {
  const { routes, flight } = load().lesson;
  expect(trace(routes.normal).length).toBeCloseTo(1661.416, 3);
  expect(trace(routes.charlieStop).length).toBeCloseTo(1081.416, 3);
  expect(trace(routes.normal).points).toEqual(["park", "west", "clear", "east", "corner", "b"]);
  expect(trace(routes.charlieStop).points.at(-1)).toBe("c");
  expect(trace(routes.lineUp).points).toEqual(["b", flight[0]]);
  expect(flight).toEqual(["line27", "bridge", "dam", "quarry", "midpoint", "abeam", "final", "rollout"]);
  for (const exit of ["delta", "echo"] as const) {
    const { points, length } = trace(routes[exit]);
    expect(points[0]).toBe(flight.at(-1));
    expect(points.at(-1)).toBe("park");
    expect(length).toBeCloseTo(1755.664, 3);
  }
  expect(trace(routes.echo.slice(0, 2)).length).toBe(1230);
  expect(trace(routes.delta.slice(0, 1)).length).toBe(880);
  expect(field.links.x27).toMatchObject({ from: "b", to: "far" });
  expect(Object.values(routes).flat()).not.toContain("x27");
});

it("retries the hold branch with the original pending change and no inherited crossing", () => {
  const { lesson } = load();
  const [initial, hold, fresh, charlie] = lesson.ground.instructions;
  expect(hold).toMatchObject({ replaces: "G1", crossing: null, hold: "a18w" });
  expect(fresh).toMatchObject({ replaces: "G2", crossing: "x18" });
  expect(charlie).toMatchObject({ replaces: "G1", crossing: null, hold: "c27" });
  expect([...lesson.routes.holdBefore18, ...lesson.routes.afterHold]).toEqual(lesson.routes.normal);

  const before = createSession<{ plan: string }, never, string>("retry", {
    ...lesson, world: { plan: initial.route },
    schedule: [{ tick: 1, phase: "withdraw", id: hold.revision, event: hold.route }],
    change: (world, action) => ({ world: action.source === "model" ? { plan: action.event } : world }),
  });
  const later = step(before);
  const retry = fork(later, checkpoint(before)!);
  expect(later.world?.plan).toBe("holdBefore18");
  expect(retry?.world?.plan).toBe("normal");
  expect(step(retry!).world).toEqual(later.world);
});

it("checks the tail, the amendment and the Charlie sign before the turn tangent", () => {
  const { lesson } = load();
  const { taxiMps, coastMps2, brakeMps2 } = trainer.surface;
  const tick = stepMs * taxiMps / 1000;
  const tail = (ticks: number) => field.points.west[0] + ticks * tick - trainer.tailM;
  expect(tail(681)).toBeCloseTo(field.holds.a18e.line[0], 8);
  expect(tail(682)).toBeGreaterThan(field.holds.a18e.line[0]);
  const trigger = lesson.ground.instructions[3].trigger!.xM;
  expect(trigger).toBe(100);
  expect(trigger - trainer.tailM).toBeGreaterThan(field.holds.a18e.line[0]);
  const brake = taxiMps ** 2 / (2 * (coastMps2 + brakeMps2));
  const stop = 5 * taxiMps + tick + brake + trainer.noseM;
  expect(trigger + stop).toBeCloseTo(127.2);
  expect(field.points.east[0] - 212.2 - stop).toBeCloseTo(40.6);
  expect(Math.hypot(20 + trainer.halfSpanM, trainer.tailM)).toBeLessThan(28);
});

describe("rejects incomplete or unsafe manifests before any module starts", () => {
  it.each<[string, (draft: Manifest) => void, string]>([
    ["unknown version", m => Object.assign(m, { revision: 2 }), "revision"],
    ["old content", m => Object.assign(m, { contentRevision: 0 }), "contentRevision"],
    ["unknown model", m => Object.assign(m, { trainerRevision: 5 }), "trainerRevision"],
    ["invalid seed", m => m.seed = 2 ** 32, "seed"],
    ["bad units", m => Object.assign(m.units, { position: "nm" }), "units.position"],
    ["nonfinite", m => m.traffic[0].positionM[1] = Infinity, "traffic.0.positionM.1"],
    ["missing weather", m => Reflect.deleteProperty(m, "weather"), "weather"],
    ["missing wind", m => Reflect.deleteProperty(m.weather, "wind"), "weather.wind"],
    ["conflicting active", m => m.landing = "09", "departure"],
    ["broadcast mismatch", m => m.weather.runway = "18", "departure"],
    ["reused channel", m => m.services.ground.channelKHz = 119850, "services.ground"],
    ["duplicate callsign", m => m.traffic[0].callsign = m.start.callsign, "traffic"],
    ["on runway", m => m.start.place = "line27", "start.place"],
    ["wing over Bravo", m => m.traffic[0].positionM[0] = 868, "traffic.0.positionM"],
    ["missing reference", m => m.evidence[1] = "A1", "evidence"],
    ["dangling link", m => m.routes.echo.splice(3, 1), "routes.echo"],
    ["swapped exit", m => m.routes.echo = m.routes.delta, "routes.echo"],
    ["cross 27", m => m.routes.normal.push("x27"), "routes.normal"],
    ["loop", m => m.routes.normal.push(...m.routes.normal), "routes.normal"],
    ["flight loop", m => m.flight[6] = "line27", "flight"],
    ["bad checkpoint", m => m.checkpoints.charlie = "b", "checkpoints.charlie"],
    ["orphan", m => m.ground.aircraft = "other", "ground"],
    ["duplicate instruction", m => m.ground.instructions[1].revision = "G1", "ground.instructions"],
    ["wrong predecessor", m => m.ground.instructions[1].replaces = "missing", "ground.instructions"],
    ["retained crossing", m => m.ground.instructions[1].crossing = "x18", "ground.instructions"],
    ["late change", m => m.ground.instructions[3].trigger!.xM = 254, "ground.instructions"],
    ["too early", m => m.ground.instructions[3].trigger!.xM = 66, "ground.instructions"],
    ["remote content", m => Object.assign(m, { url: "https://example.invalid" }), "lesson"],
  ])("%s", (_, change, path) => {
    const draft = copy();
    change(draft);
    const result = loadScenario(draft);
    expect(result).toMatchObject({ ok: false, returnTo: "/practice", path: expect.stringContaining(path) });
    expect(result).not.toHaveProperty("lesson");
  });

  it("refuses callbacks, getters, overlarge arrays and cyclic objects without invoking them", () => {
    const fn = vi.fn();
    const cyclic = copy();
    Object.assign(cyclic, { start: cyclic });
    const getter = Object.defineProperty(copy(), "weather", { get: fn });
    for (const value of [cyclic, getter, { ...copy(), start: fn }, new Array(1000000), null]) {
      expect(loadScenario(value)).toMatchObject({ ok: false, returnTo: "/practice" });
    }
    expect(fn).not.toHaveBeenCalled();
  });
});

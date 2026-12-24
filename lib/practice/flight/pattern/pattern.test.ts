import { describe, expect, it } from "vitest";
import { clearances } from "../clearances";
import { stepAir, type AirState } from "../dynamics";
import { startIndications, stepIndications } from "../indications";
import { stepSurface } from "../surface";
import { climbSnapshot, identify, startPattern, stepPattern, supply, touchdown, type Conditions, type Input } from ".";
import { choices, decide, duration, finish, open, report, view, type Choice } from "./drill";
import { cleared, descent, initial, pending, setup, type Scenario } from "./fixtures";
import { measureRoute, runwayPicture } from "./geometry";

function fly(start: Scenario, ...actions: Choice[]) {
  return actions.reduce(decide, report(open(start), "27"));
}
const ten = (count: number): Choice[] => Array(count).fill("ten");
const base: Choice[] = ["enter", ...ten(5), "descend", ...ten(4), "left", ...ten(4)];
const final: Choice[] = [...base, "left", ...ten(5), "half"];
const flare: Input = { throttle: 0.1, pitch: 0.6, trim: descent.trim, roll: 0, rudder: 0, flapsDeg: 20 };

describe("one measured 27 left pattern", () => {
  it("flies the timed strokes through the actual reporting points and flare, without locking to an axis", () => {
    const d = fly("circuit", ...final);
    const { route, flight } = d.plane;
    expect([route.downwind, route.midpoint, route.abeam, route.base, route.final].map(m => m?.tick))
      .toEqual([155, 709, 1273, 2459, 3563]);
    expect(route.midpoint!.eastM).toBeCloseTo(0.315662, 5);
    expect(route.midpoint!.northM).toBeCloseTo(-1868.176921, 5);
    expect(route.abeam!.eastM).toBeCloseTo(900.426007, 5);
    expect(route.base!.northM).toBeLessThan(-1500);
    expect(route.overshoot).toBeUndefined();
    expect(route.wrongSide).toBeUndefined();
    expect(flight.air.courseTrueDeg).toBe(270);
    expect(flight.air.positionM).toEqual([expect.closeTo(711.6509, 4), expect.closeTo(0.07223342, 7), expect.closeTo(2.67763, 5)]);
    const ended = decide(d, "flare");
    const t = touchdown(ended.plane)!;
    expect(t.tick).toBe(4623);
    expect(t.contact.airFraction).toBeCloseTo(0.719405679, 8);
    expect(t.contact.sample.positionM).toEqual([expect.closeTo(643.256927, 5), expect.closeTo(0.07223342, 7), 0]);
    expect(t.contact.sample.groundMps[0]).toBeCloseTo(-29.02191964, 7);
    expect(t.contact.sample.groundMps[2]).toBeCloseTo(-0.92855649, 7);
    expect(t.systems.fuelL).toBeCloseTo(70.58087660, 7);
    expect(decide(ended, "go")).toBe(ended);
  });

  it("separates heading from track, the wrong side from an entry, and late turns from corrections", () => {
    const entry = initial("circuit").air;
    const s = { ...entry, positionM: [0, -1852, 304.8] as const, headingTrueDeg: 90 };
    const at = runwayPicture(s);
    expect(at.bearing).toBeCloseTo(25.92, 2);
    expect(90 - at.bearing!).toBeCloseTo(64.08, 2);
    expect(measureRoute({ leg: "joining" }, s, { ...s, groundMps: [0, 32, 0] }, 1, false).downwind).toBeUndefined();
    const wrong = fly("north", "enter", ...ten(4));
    expect(wrong.plane.route.wrongSide?.northM).toBeGreaterThan(0);
    expect(wrong.plane.route.downwind).toBeUndefined();
    expect(wrong.plane.route.midpoint).toBeUndefined();
    const wide = fly("circuit", ...base, "five", "left");
    expect(wide.plane.route.overshoot!.northM).toBeGreaterThan(15);
    expect(wide.plane.flight.air.positionM[1]).toBeGreaterThan(150);
    expect(wide.plane.flight.air.courseTrueDeg).not.toBe(270);
    expect(touchdown(wide.plane)).toBeNull();
  });

  it("compares the aligned and displaced final using independent ground distances", () => {
    const aligned = fly("final", "ten"), offset = fly("offset", "ten");
    expect(view(aligned).picture.along).toBeCloseTo(711.498 + 320 * Math.cos(Math.PI / 60) - 900, 8);
    expect(view(aligned).picture.cross).toBe(0);
    expect(view(offset).picture.cross).toBe(48);
    expect(offset.plane.flight.air.groundMps[2]).toBeLessThan(aligned.plane.flight.air.groundMps[2]);
    const impact = decide(offset, "ten").plane;
    expect(impact.end).toMatchObject({ kind: "intersection", reason: "contact sink" });
    expect(touchdown(impact)).toBeNull();
  });
});

describe("permission, recognition and flight are independent", () => {
  it("suspends a single active landing for confirmation, never a withdrawal or unrelated grant", () => {
    const plane = fly("final", "ten", "ten").plane;
    const dispute: Conditions = {
      ...cleared, authority: { instruction: clearances.land, available: false, disputed: true },
    };
    const held = supply(plane, dispute);
    expect(held.permission).toBe("disputed");
    expect(supply(held, dispute)).toBe(held);
    expect(supply(held, cleared).permission).toBe("land");
    expect(supply(fly("continue").plane, dispute).permission).toBe("withdrawn");
    const conflicting = { instruction: clearances.land, available: true, disputed: true };
    const wrong = { ...dispute, authority: { instruction: clearances.takeoff, available: false, disputed: true } } as const;
    const closed: Conditions[] = [
      { ...dispute, withdrawn: true }, { ...dispute, traffic: "unknown" }, { ...dispute, traffic: "occupied" },
      wrong, { ...dispute, authority: null }, { ...dispute, authority: conflicting } as unknown as Conditions,
    ];
    for (const observation of closed) {
      const withdrawn = supply(held, observation);
      expect(withdrawn.permission).toBe("withdrawn");
      expect(supply(supply(withdrawn, dispute), cleared).permission).toBe("withdrawn");
    }
    let contact = held;
    for (let i = 0; i < 60 && !contact.end; i++) contact = stepPattern(contact, flare, dispute);
    expect(contact.end).toMatchObject({ kind: "intersection", reason: "landing authority unresolved", transfer: null });
    expect(touchdown(supply(contact, cleared))).toBeNull();
  });

  it("pauses a late bank at an inapplicable instruction and flies only the selected remainder", () => {
    const late = fly("circuit", ...base, "ten", "ten");
    const interrupted = decide(late, "left");
    expect(interrupted.plane.flight.tick).toBe(3768);
    expect(interrupted.plane.flight.air.bankDeg).toBe(-20);
    expect(interrupted.plane.permission).toBe("unavailable");
    expect(choices(interrupted)).toEqual(["complete", "go"]);
    expect(duration(interrupted, "complete")).toBe(10);
    expect(decide(interrupted, "left")).toBe(interrupted);
    expect(decide(interrupted, "go").plane.permission).toBe("closed");
    const result = decide(interrupted, "complete");
    expect(result.plane.permission).toBe("unavailable");
    expect(result.plane.flight.air.bankDeg).toBe(0);
    let reference = late.plane;
    for (let i = 0; i < 304; i++) {
      const roll = i < 20 ? -1 : i >= 284 ? 1 : 0;
      reference = stepPattern(reference, { ...flare, ...descent, pitch: 0, roll }, pending);
    }
    expect(result.plane.flight).toEqual(reference.flight);
  });

  it("stops on a fresh withdrawal and leaves even a physically aligned contact unresolved", () => {
    const change = fly("amendment", "ten");
    expect(change.plane.flight.tick).toBe(160);
    expect(change.plane.permission).toBe("withdrawn");
    expect(supply(change.plane, cleared).permission).toBe("withdrawn");
    const stopped = ["ten", "one", "one", "flare"].reduce((d, c) => decide(d, c as Choice), change);
    expect(stopped.plane.end).toMatchObject({ kind: "intersection", contact: { blockedBy: null }, transfer: null });
    expect(touchdown(fly("continue", "ten", "ten", "flare").plane)).toBeNull();
    const final = fly("final", "ten", "ten");
    for (const runway of [null, "09", "18", "27R"]) {
      const end = decide(report(final, runway), "flare");
      expect(touchdown(end.plane)).toBeNull();
      expect(touchdown(report(end, "27").plane)).toBeNull();
    }
    const other = { ...cleared, authority: { instruction: clearances.takeoff, available: true } };
    expect(supply(final.plane, other).permission).toBe("withdrawn");
    expect(supply(final.plane, { ...cleared, traffic: "unknown" }).permission).toBe("withdrawn");
  });

  it("keeps descending at go-around entry, then hands off the actual climb without a grant", () => {
    const before = fly("final", "ten").plane;
    const input = { ...flare, throttle: 1, pitch: 0.4, goAround: true };
    const first = stepPattern(before, input, cleared);
    const { air } = before.flight;
    expect(first.flight.air.positionM[2]).toBeCloseTo(air.positionM[2] + 0.05 * air.groundMps[2], 10);
    expect(first.flight.air.positionM[0]).toBeCloseTo(air.positionM[0] + 0.05 * air.groundMps[0], 10);
    expect(first.permission).toBe("closed");
    expect(climbSnapshot(first)).toBeNull();
    const two = fly("final", "ten", "go");
    expect(two.plane.flight.air.groundMps[2]).toBeGreaterThan(0);
    expect(view(two).p!.verticalFpm).toBeLessThan(0);
    const d = decide(two, "climb");
    const next = climbSnapshot(d.plane)!;
    expect(finish(d)).toBe("climbing");
    expect(touchdown(d.plane)).toBeNull();
    expect(next.air.positionM[0]).toBeCloseTo(704.44, 2);
    expect(next.air.positionM[2]).toBeCloseTo(24.7713, 4);
    expect(next.systems.fuelL).toBeCloseTo(before.flight.systems.fuelL - 30 / 360, 9);
    const fresh = startPattern(next, pending);
    if (!fresh.ok) throw new Error(fresh.reason);
    expect(fresh.state.permission).toBe("none");
    expect(fresh.state.route.final).toBeUndefined();
    expect(fresh.state.flight).toBe(next);
    expect(supply(d.plane, cleared).permission).toBe("closed");
    expect(stepPattern(fresh.state, input, pending).flight.tick).toBe(next.tick + 1);
    const tooLate = fly("final", "ten", "ten", "one", "go").plane;
    expect(tooLate.end).toMatchObject({ kind: "intersection", reason: "contact during go-around" });
    expect(touchdown(tooLate)).toBeNull();
    expect(climbSnapshot(tooLate)).toBeNull();
  });
});

describe("first contact", () => {
  function approach(state: Partial<AirState> = {}) {
    const flight = setup({
      positionM: [650, 0, 0.02], courseTrueDeg: 270, bankDeg: 0, yawOffsetDeg: 0,
      airspeedMps: 32, pitchDeg: 7, pathDeg: -1, ...state,
    }, descent);
    const started = startPattern(flight, cleared);
    if (!started.ok) throw new Error(started.reason);
    return identify(started.state, "27");
  }

  it("keeps one charge of fuel, the residual fraction, continuous velocity and the previous instruments", () => {
    const before = approach();
    const p = stepPattern(before, flare, cleared);
    const t = touchdown(p)!;
    const { sample: s, airFraction, remainingSec } = t.contact;
    const time = 0.02 / (32 * Math.sin(Math.PI / 180));
    expect(airFraction * 0.05).toBeCloseTo(time, 12);
    expect(remainingSec).toBeCloseTo(0.05 - time, 12);
    expect(t.priorIndications).toBe(before.flight.indications);
    expect(t.tick).toBe(t.priorIndications.tick + 1);
    expect(t.systems.fuelL).toBeCloseTo(72 - (6 + 24 * 0.1) * 0.05 / 3600, 11);
    const surface = {
      speedMps: -s.groundMps[0], pitchDeg: s.pitchDeg, eastM: s.positionM[0], northM: s.positionM[1],
      headingTrueDeg: s.headingTrueDeg, parkingBrake: false,
    };
    const end = stepSurface(surface, {
      drive: t.controls.drive, brake: 0, rudder: 0, pitchRateDegPerSec: -4,
    }, remainingSec / 0.05);
    if (!end.ok) throw new Error(end.reason);
    const expected = 650 - 32 * Math.cos(Math.PI / 180) * time + s.groundMps[0] * (0.05 - time);
    expect(end.state.eastM).toBeCloseTo(expected, 10);
    expect(end.state.speedMps).toBe(-s.groundMps[0]);
    expect(stepIndications(t.priorIndications, {
      tick: t.tick, systems: t.systems, weather: t.weather, motion: { kind: "surface", ...end.state, curvatureRadPerM: 0 },
    }).tick).toBe(1);
    expect(stepPattern(p, flare, cleared)).toBe(p);
  });

  it("can finish a split step on the exact last interval of fuel but never assumes partial drive", () => {
    function contactWith(fuelL: number) {
      const f = approach().flight;
      const systems = { ...f.systems, fuelL };
      const indications = startIndications({ tick: 0, systems, weather: f.weather, motion: { kind: "air", ...f.air } });
      const start = startPattern({ ...f, systems, indications }, cleared);
      if (!start.ok) throw new Error(start.reason);
      return stepPattern(identify(start.state, "27"), flare, cleared);
    }
    const last = (6 + 24 * flare.throttle) / 72_000;
    const full = touchdown(contactWith(last))!;
    expect(full.systems.engine).toEqual({ kind: "stopped", reason: "empty-tank" });
    expect(full.systems.fuelL).toBe(0);
    expect(full.controls.drive).toBe(0.1);
    const short = contactWith(last * 0.99);
    expect(short.end).toMatchObject({ kind: "unsupported", reason: "engine power unavailable" });
    expect(touchdown(short)).toBeNull();
  });

  it("rejects both lateral and longitudinal footprint edges and a sub-degree mismatch", () => {
    const dz = 32 * Math.sin(Math.PI / 180) * 0.05;
    const traveled = 32 * Math.cos(Math.PI / 180) * 0.05;
    for (const [x, y] of [[650, -9.6], [650, 9.6], [893.8, 0], [-898, 0]]) {
      const state = approach({ positionM: [x + traveled, y, dz] });
      expect(touchdown(stepPattern(state, flare, cleared))).toBeNull();
    }
    const good = approach({ positionM: [650, 9.599, dz] });
    const t = touchdown(stepPattern(good, flare, cleared))!;
    expect(t.contact.remainingSec).toBe(0);
    expect(t.contact.airFraction).toBe(1);
    expect(touchdown(stepPattern(approach({ courseTrueDeg: 270.00000001 }), flare, cleared))).toBeNull();
    expect(touchdown(stepPattern(good, { ...flare, goAround: true }, cleared))).toBeNull();
    expect(touchdown(stepPattern(good, flare, { ...cleared, withdrawn: true }))).toBeNull();
  });

  it("keeps the last supported airborne sample on invalid inputs and preserves actual flap extension", () => {
    const p = open("final").plane, f = p.flight;
    expect(startPattern({ ...f, tick: 10 }, cleared).ok).toBe(false);
    expect(startPattern({ ...f, air: { ...f.air, groundMps: [0, 0, 0] } }, cleared).ok).toBe(false);
    expect(startPattern({ ...f, air: { ...f.air, slow: !f.air.slow } }, cleared).ok).toBe(false);
    expect(startPattern({ ...f, air: { ...f.air, alphaDeg: f.air.alphaDeg + 1 } }, cleared).ok).toBe(false);
    const invalid = stepPattern(p, { ...flare, throttle: NaN }, cleared);
    expect(invalid.flight).toBe(f);
    expect(invalid.end?.kind).toBe("unsupported");
    const next = stepPattern(p, { ...flare, flapsDeg: 0 }, cleared);
    expect(next.flight.systems.flapsDeg).toBe(19.75);
    const expected = stepAir(f.air, { ...f.controls, drive: 0.1, pitch: 0.6 }, f.weather, "approach");
    if (expected.kind !== "airborne") throw new Error(expected.kind);
    expect(next.flight.air.positionM).toEqual(expected.sample.positionM);
    expect(next.flight.air.pathDeg).toBe(expected.sample.pathDeg);
    expect(startPattern(next.flight, pending).ok).toBe(true);
  });
});

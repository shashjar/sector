import { describe, expect, it } from "vitest";
import { acknowledge, clearances, consume, deliver, G1, G2, issue, type ClearanceLedger } from "../clearances";
import { startSurface, stepSurface, type SurfaceState } from "../surface";
import { assessTaxi, type Track } from ".";
import { contact } from "./measure";

const grant = acknowledge(deliver(issue([], G1), G1, "received"), G1);
const west = consume(grant, G1, G1.actions[0]);
const changed = deliver(issue(west, G2), G2, "blocked");
const roll = { drive: 0.10, brake: 0, rudder: 0 };

function approaching(eastM = -62.2, overrides: Partial<SurfaceState> = {}): Track {
  const aircraft = { ...startSurface(), eastM, speedMps: 4, parkingBrake: false, ...overrides };
  return { tick: 598, aircraft, leg: "west", passage: null };
}

function sweep(start: SurfaceState, rudder = 0, fraction = 1) {
  const next = stepSurface(start, { ...roll, rudder }, fraction);
  if (!next.ok) throw new Error(next.reason);
  return next;
}
function step(track: Track, ledger: ClearanceLedger, rudder = 0) {
  return assessTaxi(track, ledger, track.tick + 1, [sweep(track.aircraft, rudder).sweep]);
}

describe("evidence along Alpha", () => {
  it.each([-1e-9, 1e-9])("keeps the authorized 18 crossing protected through a %s m edge residual", residual => {
    const before = approaching(-62.2 + residual, { headingTrueDeg: 89.99999999999413 });
    const withdrawn = step(before, changed);
    expect(withdrawn.suspend).toBe(true);
    expect(withdrawn.events[0].kind).toBe("uncertain");
    expect(withdrawn.track.passage).toBeNull();

    const entry = step(before, west);
    expect(entry.suspend).toBe(false);
    expect(entry.events[0].kind).toBe("crossing");
    expect(entry.track.passage).toEqual({ revision: "G1", cleared: false });
    expect(entry.track.aircraft.eastM).toBeCloseTo(-62 + residual, 11);
    expect(entry.ledger).toBe(west);
    expect(step(entry.track, changed).suspend).toBe(true);

    let next = entry;
    for (let i = 0; i < 641; i++) next = step(next.track, next.ledger);
    expect(next.track.aircraft.eastM).toBeCloseTo(66.2 + residual, 10);
    expect(next.track.passage?.cleared).toBe(false);
    expect(next.ledger).toBe(west);
    expect(next.events).toEqual([]);
    const clear = step(next.track, next.ledger);
    expect(clear.suspend).toBe(false);
    expect(clear.events[0].kind).toBe("tail-clear");
    expect(clear.ledger).toBe(west);
    next = clear;
    for (let i = 0; i < 19; i++) next = step(next.track, next.ledger);
    expect(next.track.leg).toBe("clear");
    expect(next.ledger[0].next).toBe(2);
  });

  it("preserves unknown starts, stationary contacts, skew and protection outside the error band", () => {
    for (const residual of [-1e-9, 1e-9]) {
      expect(step(approaching(-62 + residual), west).suspend).toBe(true);
      expect(step(approaching(-62 + residual, { speedMps: 0 }), west).suspend).toBe(true);
    }
    const skew = 0.1 * Math.PI / 180;
    const skewX = -60 - 2.2 * Math.cos(skew) - 5.4 * Math.sin(skew) + 1e-9;
    expect(step(approaching(skewX, { headingTrueDeg: 89.9 }), west).events[0].kind).toBe("uncertain");
    expect(step(approaching(-62.2 - 2e-8), west).events).toEqual([]);
    expect(step(approaching(-62.2 + 2e-8), changed).events[0].kind).toBe("incursion");
  });

  it("applies the due withdrawal before the footprint at 600, never retroactively", () => {
    const before = step(approaching(-62.2, { speedMps: 2 }), west);
    expect(before.track.tick).toBe(599);
    expect(before.track.aircraft.eastM).toBe(-62.1);
    expect(before.events).toEqual([]);
    const blocked = step(before.track, changed);
    expect(blocked.events).toMatchObject([{ tick: 600, kind: "contact", place: "a18w", revision: "G2", received: false }]);
    expect(blocked.suspend).toBe(true);

    const authorized = step(before.track, west);
    expect(authorized.events).toMatchObject([{ tick: 600, kind: "crossing", place: "a18w", revision: "G1" }]);
    const late = step(authorized.track, changed);
    expect(late.events).toMatchObject([{ tick: 601, kind: "uncertain", revision: "G2" }]);
    expect(late.suspend).toBe(true);
    expect(authorized.track.passage).toEqual({ revision: "G1", cleared: false });
  });

  it("waits for the tail, consumes once at the exit, rejects reentry and a prior grant", () => {
    let current = step(approaching(-70), west);
    for (let i = 1; i < 681; i++) current = step(current.track, current.ledger);
    expect(current.track.aircraft.eastM).toBe(66.2);
    expect(current.track.passage?.cleared).toBe(false);
    expect(current.events).toEqual([]);
    current = step(current.track, current.ledger);
    expect(current.events).toMatchObject([{ kind: "tail-clear", place: "a18e", revision: "G1" }]);
    expect(current.ledger).toBe(west);
    for (let i = 682; i < 700; i++) current = step(current.track, current.ledger);
    expect(current.track).toMatchObject({ leg: "clear", aircraft: { eastM: 70 } });
    expect(current.ledger[0].next).toBe(2);
    const reentry = { ...approaching(-62.1), passage: current.track.passage };
    for (const ledger of [current.ledger, west]) {
      expect(step(reentry, ledger).events).toMatchObject([{ kind: "incursion", place: "a18w" }]);
    }
  });

  it("checks the actual action even with the right callsign, aircraft location and runway", () => {
    const cancel = deliver(issue(west, clearances.cancelG1), clearances.cancelG1, "received");
    const pending = issue([], G1);
    const extraHold = deliver(issue(west, clearances.holdAlpha), clearances.holdAlpha, "received");
    for (const ledger of [[], cancel, grant, changed, pending, extraHold]) {
      const result = step(approaching(-62.1), ledger);
      expect(result.suspend).toBe(true);
      expect(result.events[0].kind).toBe(ledger === pending || ledger === extraHold ? "uncertain" : "incursion");
    }
  });

  it("cannot turn a different pilot's crossing, a Tower roll or a stale hold marker into credit", () => {
    const other = west.map(row => ({ ...row, instruction: { ...row.instruction, aircraft: "N743KT" } }));
    expect(step(approaching(-62.1), other).events[0].kind).toBe("incursion");
    const tower = acknowledge(deliver(issue([], clearances.takeoff), clearances.takeoff, "received"), clearances.takeoff);
    expect(step(approaching(0, { northM: 0 }), tower).events.map(event => event.kind)).toEqual(["uncertain", "uncertain"]);
    const hold = acknowledge(deliver(issue(west, G2), G2, "received"), G2);
    const stale = approaching(68, { speedMps: 0.08 });
    const braking = stepSurface(stale.aircraft, { drive: 0, rudder: 0, brake: 1 });
    if (!braking.ok) throw new Error(braking.reason);
    const stop = assessTaxi(stale, hold, 599, [braking.sweep]);
    expect(stop.events).toMatchObject([{ kind: "uncertain", place: "a18w" }]);
    expect(stop.suspend).toBe(true);
  });

  it("uses only a fresh crossing after holding on G2", () => {
    const hold = acknowledge(deliver(issue(west, G2), G2, "received"), G2);
    const fresh = acknowledge(deliver(issue(hold, clearances.G3), clearances.G3, "received"), clearances.G3);
    expect(step(approaching(-62.1), hold).events[0].kind).toBe("incursion");
    expect(step(approaching(-62.1), fresh).events).toMatchObject([{ kind: "crossing", revision: "G3" }]);
  });

  it("counts a 0.1 mm intrusion between two clear samples at a turning corner", () => {
    // The outside front corner orbits at sqrt((20+5.4)^2+2^2).
    // Its eastmost point occurs halfway through this 0.01 radian turn.
    const heading = Math.atan2(2, 25.4) + 0.005;
    const x = -60 + 0.0001 - Math.hypot(25.4, 2) + 20 * Math.cos(heading);
    const result = step(approaching(x, { headingTrueDeg: heading * 180 / Math.PI }), changed, -1);
    expect(result.events).toMatchObject([{ kind: "incursion", place: "a18w" }]);
    const sample = result.events[0].sample!;
    expect(sample.before[2]).toBeLessThan(-60);
    expect(sample.after[2]).toBeLessThan(-60);
    expect(sample.extent[2]).toBeCloseTo(-59.9999, 10);
  });

  it("preserves a split tick and withholds on discontinuity, unsupported or missing evidence", () => {
    const track = approaching(-62.1);
    const first = sweep(track.aircraft, 0, 0.75);
    const last = sweep(first.state, 0, 0.25);
    const split = assessTaxi(track, west, 599, [first.sweep, last.sweep]);
    expect(split.events).toMatchObject([{ kind: "crossing", sample: { sweep: { durationSec: 0.0375 } } }]);
    expect(split.track.aircraft).toEqual(last.state);
    const full = sweep(track.aircraft).sweep;
    for (const pieces of [[], [first.sweep], [first.sweep, first.sweep], [last.sweep, first.sweep],
      [{ ...full, distanceM: NaN }], [{ ...full, movingSec: 0 }], [{ ...full, pitchRateDegPerSec: 1 }],
      [{ ...full, curvatureRadPerM: 3 }]]) {
      const result = assessTaxi(track, west, 599, pieces);
      expect(result).toMatchObject({ track, ledger: west, suspend: true, events: [{ kind: "uncertain", sample: null }] });
    }
    expect(assessTaxi(track, west, 598, [full]).suspend).toBe(true);
  });

  it("checks the whole protected strips, including their overlap, without guessing near corners", () => {
    const both = step(approaching(0, { northM: 0 }), west);
    expect(both.events).toMatchObject([{ kind: "incursion", place: "p18" }, { kind: "incursion", place: "p27" }]);
    const corner = step(approaching(-62.1, { northM: 661 }), west);
    expect(corner.events).toMatchObject([{ kind: "uncertain", place: "p18" }]);
    expect(contact([-68, -260, -60 - 1e-9, -250], "18")).toBe("unknown");
    expect(contact([-68, -260, NaN, -250], "18")).toBe("unknown");
  });
});

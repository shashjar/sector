import { describe, expect, it } from "vitest";
import { acknowledge, deliver, G1, G2, issue } from "../clearances";
import { startTrack, type Track } from "../ground-route";
import { measureTick } from "../ground-route/measure";
import { startSurface, type SurfaceState } from "../surface";
import { measureTaxi, stoppedAt, trigger } from "./route";
import { steer } from "./steering";

const steady = { brake: 0, drive: 0.1, rudder: 0 };
const moving = { ...startSurface(), parkingBrake: false, speedMps: 4 };
const deg = 180 / Math.PI;

describe("the full footprint and both sides of an amendment", () => {
  it.each(["west", "b", "c"] as const)("requires a stationary, clear box at %s", leg => {
    function at(distance: number, overrides?: Partial<SurfaceState>) {
      const point = leg === "west" ? { eastM: distance } : {
        northM: distance, eastM: leg === "b" ? 880 : 300, headingTrueDeg: 0,
      };
      return stoppedAt({ ...startTrack(), leg, aircraft: { ...startSurface(), ...point, ...overrides } });
    }
    expect(at(-70.000001)).toBeNull();
    expect(at(-70)).toBe(leg);
    expect(at(-70, { speedMps: 1e-10 })).toBeNull();
    expect(at(-62.000001)).toBe(leg);
    expect(at(-62.000001, { headingTrueDeg: leg === "west" ? 89 : 1 })).toBeNull();
    for (const d of [-62.000000001, -62, -61.999999999]) expect(at(d)).toBeNull();
  });

  it.each([["holdBefore18", -180, "G2"], ["charlieStop", 100, "charlieStop"]] as const)(
    "schedules %s just once at its forward tangent", (trial, x, revision) => {
      const at = (eastM: number) => ({ ...startTrack(), aircraft: { ...moving, eastM } });
      expect(trigger(trial, at(x - 1.1), at(x - 0.1))).toBeNull();
      expect(trigger(trial, at(x - 0.1), at(x))).toBe(revision);
      expect(trigger(trial, at(x), at(x + 0.1))).toBeNull();
      expect(trigger(trial, at(x), at(x - 0.1))).toBeNull();
    });

  it("limits an unresolved West stop to a confirmed approach, never the protected side", () => {
    const sent = deliver(issue([], G1), G1, "received");
    const approach = acknowledge(sent, G1);
    const current = deliver(issue(approach, G2), G2, "blocked");
    function test(eastM: number, ledger = current) {
      const track: Track = { ...startTrack(), aircraft: { ...moving, eastM } };
      return measureTaxi(track, ledger, 1, steer(track.aircraft, steady, false)!.sweeps);
    }
    expect(test(-70.2)).toMatchObject({ suspend: false, track: { leg: "park" }, ledger: current, events: [] });
    expect(test(-70.2, issue(sent, G2)).suspend).toBe(true);
    for (const swapped of ["G1", "G2"]) {
      const other = current.map(row => row.instruction.revision === swapped
        ? { ...row, instruction: { ...row.instruction, aircraft: "N743KT" } } : row);
      expect(test(-70.2, other).suspend).toBe(true);
    }
    expect(test(-62.201).suspend).toBe(false);
    expect(test(-62.2)).toMatchObject({ suspend: true, events: [{ kind: "contact", place: "a18w" }] });
    expect(test(-62.199)).toMatchObject({ suspend: true, events: [{ kind: "incursion", place: "a18w" }] });
  });
});

describe("pilot-selected turn to north", () => {
  it("starts where selected, preserves any offset and cannot drive or brake the aircraft", () => {
    const parked = startSurface();
    expect(steer(parked, steady, true)!.surface).toEqual(parked);
    for (const eastM of [855, 860, 865]) {
      let p = { ...moving, eastM };
      for (let n = 1; n <= 158; n++) {
        const result = steer(p, steady, true)!;
        expect(result.turning).toBe(n < 158);
        p = result.surface;
      }
      expect(p.eastM).toBeCloseTo(eastM + 20, 10);
      expect(p.northM).toBeCloseTo(-240 + 31.6 - Math.PI * 10, 10);
      expect(p.speedMps).toBe(4);
    }
    expect(steer(moving, { ...steady, rudder: 0.1 }, true)).toBeNull();
    for (const headingTrueDeg of [0, 90.000001, 359]) {
      expect(steer({ ...moving, headingTrueDeg }, steady, true)).toBeNull();
    }
  });

  it.each([
    [4, 0.1, 0, 0.2, 4],
    [2, 0.3, 0, 0.1005, 2.02],
    [0.04, 0, 1, 0.0005, 0],
  ])("checks the split before, at and after the end of a %s m/s tick", (speedMps, drive, brake, distance, v) => {
    for (const fraction of [0.5, 0.99999, 1, 1.00001]) {
      const headingTrueDeg = fraction * distance / 20 * deg;
      const start = { ...moving, speedMps, headingTrueDeg };
      const out = steer(start, { drive, brake, rudder: 0 }, true)!;
      expect(measureTick(start, out.sweeps)).not.toBeNull();
      expect(out.sweeps.reduce((n, s) => n + s.distanceM, 0)).toBeCloseTo(distance, 12);
      expect(out.surface.speedMps).toBeCloseTo(v, 12);
      expect(out.surface.headingTrueDeg).toBeCloseTo(Math.max(0, fraction - 1) * distance / 20 * deg, 12);
      expect(out.turning).toBe(fraction > 1);
    }
  });
});

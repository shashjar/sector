import { describe, expect, it } from "vitest";
import { solveLeg } from "../../navlog";
import { field, weather } from "../fixtures/localLesson";
import { calm, changing, crosswind } from "./fixtures";
import {
  copyWeather, groundVelocity, indicatedAltitudeFt, prepareWeather, sightLimit, weatherAt,
  type Velocity,
} from "./index";

function read(input: unknown) {
  const result = prepareWeather(input);
  if (!result.ok) throw Error(result.path);
  return result.timeline;
}

function withChanges(changes: object) {
  return { ...calm, issues: [{ tick: 0, conditions: { ...weather, ...changes } }] };
}

function from(fromTrueDeg: number, speedKt = 10) {
  return read(withChanges({ wind: { kind: "directional", fromTrueDeg, speedKt } }))[0];
}

describe("one wind, two references", () => {
  // 5 m/s = 18 km/h. Nominal true courses below need no crab.
  const fiveMpsKt = 18000 / 1852;
  it.each<[number, number, Velocity, number]>([
    [0, 180, [0, -5, 0], 360],
    [90, 270, [-5, 0, 0], 90],
    [180, 0, [0, 5, 0], 180],
    [270, 90, [5, 0, 0], 270],
    [360, 180, [0, -5, 0], 360],
  ])("from %i true extends downwind", (bearing, sock, drift, report) => {
    const w = from(bearing, fiveMpsKt);
    expect(w.sock).toMatchObject({ towardTrueDeg: sock });
    expect(w.report.wind).toMatchObject({ fromMagneticDeg: report });
    expect(w.motion).toMatchObject({ kind: "steady", vector: drift, windSupportsRunway27: bearing === 270 });
  });

  it("subtracts east variation before rounding only the magnetic report", () => {
    const w = from(276);
    expect(w.observation.wind).toMatchObject({ fromTrueDeg: 276 });
    expect(w.report.wind).toMatchObject({ fromMagneticDeg: 270 }); // 273 rounds to 270
    expect(w.sock).toMatchObject({ towardTrueDeg: 96 });
    expect(from(7).report.wind).toMatchObject({ fromMagneticDeg: 360 });
    expect(from(8).report.wind).toMatchObject({ fromMagneticDeg: 10 });
    expect(from(357).report.wind).toMatchObject({ fromMagneticDeg: 350 });
  });

  it("keeps sub-degree observations intact even when the broadcast rounds to the runway heading", () => {
    for (const angle of [269.99999999999994, 270.00000000000006, 270.1]) {
      const w = from(angle);
      expect(w.observation.wind).toMatchObject({ fromTrueDeg: angle });
      expect(w.report.wind).toMatchObject({ fromMagneticDeg: 270 });
      expect(w.motion).toMatchObject({ windSupportsRunway27: false });
    }
    expect(from(7.99999999999999).report.wind).toMatchObject({ fromMagneticDeg: 360 });
  });

  it("adds the same vector exactly once on reciprocal legs, keeping vertical speed", () => {
    const w = from(270, fiveMpsKt);
    expect(groundVelocity(w, [-45, 0, -2])).toEqual([-40, 0, -2]);
    expect(groundVelocity(w, [45, 0, 1])).toEqual([50, 0, 1]);
    const [east, north] = groundVelocity(w, [0, 45, 0])!;
    expect(Math.atan2(east, north) * 180 / Math.PI).toBeCloseTo(6.34, 2);
    expect(Math.hypot(east, north)).toBeCloseTo(45.277, 3);
    expect(groundVelocity(w, [NaN, 1, 0])).toBeNull();
  });

  it("a heading held into a crosswind drifts, a navlog correction cancels it", () => {
    const w = read(crosswind)[0];
    expect(groundVelocity(w, [-45, 0, 0])?.[1]).toBeCloseTo(-5.14444, 5);
    const solution = solveLeg({ course: 270, distanceNm: 4, windFrom: 0, windKt: 10, tasKt: 80, flowGph: 1 });
    if (solution.kind !== "solved") throw Error(solution.kind);
    const heading = solution.triangle.values.heading * Math.PI / 180;
    const v = 80 * 1852 / 3600;
    const [east, north] = groundVelocity(w, [v * Math.sin(heading), v * Math.cos(heading), 0])!;
    expect(north).toBeCloseTo(0, 10);
    expect(east).toBeCloseTo(-Math.sqrt(80 ** 2 - 10 ** 2) * 1852 / 3600, 10);
    expect(w.motion).toMatchObject({ windSupportsRunway27: false });
  });

  it("keeps calm, unavailable and gusting wind separate in all consumers", () => {
    const still = read(calm)[0];
    expect(still.report.wind).toEqual({ kind: "calm" });
    expect(still.sock).toEqual({ kind: "calm" });
    expect(groundVelocity(still, [10, 20, 3])).toEqual([10, 20, 3]);
    const missing = read(withChanges({ wind: null }))[0];
    expect(missing.report.wind).toBeNull();
    expect(missing.sock).toBeNull();
    expect(groundVelocity(missing, [10, 20, 3])).toBeNull();
    const gust = read(withChanges({ wind: { kind: "directional", fromTrueDeg: 90, speedKt: 8, gustKt: 14 } }))[0];
    expect(gust.report.wind).toMatchObject({ speedKt: 8, gustKt: 14 });
    expect(gust.motion).toEqual({ kind: "suspend", reason: "gusts" });
    expect(from(270, fiveMpsKt * 2).motion.kind).toBe("steady");
    expect(from(270, fiveMpsKt * 2 + 0.001).motion).toMatchObject({ reason: "wind limit" });
  });

  it.each([
    [-1, 8, 9], [361, 8, 9], [0, 0, 12], [0, -1, 12], [0, 10, 10], [0, 12, 8], [0, 12, 121], [0, 12, NaN],
  ])("rejects malformed wind %s at %s gusting %s", (fromTrueDeg, speedKt, gustKt) => {
    expect(prepareWeather(withChanges({ wind: { kind: "directional", fromTrueDeg, speedKt, gustKt } }))).toMatchObject({ ok: false });
  });
});

describe("projection and altimeter", () => {
  it.each(["18", null])("keeps wind alignment independent of runway %s and missing cues", runway => {
    const w = read(withChanges({ runway, daylight: false, altimeterInHg: null }))[0];
    expect(w.motion).toMatchObject({ kind: "steady", windSupportsRunway27: true });
    expect(w.report.runway).toBe(runway);
    expect(sightLimit(w, 100, 1.7, 0)).toBe("unsupported");
    expect(indicatedAltitudeFt(w, 0, 29.92)).toBeNull();
    expect(groundVelocity(w, [0, 45, 0])).toEqual([0, 45, 0]);
    expect(w).not.toHaveProperty("authority");
  });

  it("keeps statute miles, field meters, ceilings AGL and elevation MSL distinct", () => {
    const w = read(withChanges({ visibilitySm: 1, sky: { cover: "broken", baseFtAgl: 1000 } }))[0];
    expect(w.view).toEqual({ kind: "daylight", rangeM: 1609.344, ceilingFtMsl: 1100 });
    expect(sightLimit(w, 1609.344, 1.7, 3)).toBe("possible");
    expect(sightLimit(w, 1610, 1.7, 3)).toBe("beyond-range");
    expect(sightLimit(w, 600, 1.7, 304.8)).toBe("ceiling");
    expect(sightLimit(w, 600, 305, 0)).toBe("ceiling");
    expect(indicatedAltitudeFt(w, 0, 29.92)).toBe(field.elevationFtMsl);
    expect(indicatedAltitudeFt(w, 883.92, 29.92)).toBeCloseTo(3000);
    expect(indicatedAltitudeFt(w, 0, 30.02)).toBeNull();
    expect(indicatedAltitudeFt(w, -1, 29.92)).toBeNull();
    expect(indicatedAltitudeFt(w, Number.MAX_VALUE, 29.92)).toBeNull();
    expect(indicatedAltitudeFt(read(withChanges({ altimeterInHg: null }))[0], 0, 29.92)).toBeNull();
  });

  it("never promotes scattered cloud to a ceiling or makes unknown or night visible", () => {
    const scattered = read(withChanges({ sky: { cover: "scattered", baseFtAgl: 1000 } }))[0];
    expect(sightLimit(scattered, 600, 1.7, 305)).toBe("possible");
    expect(sightLimit(scattered, NaN, 1.7, 305)).toBe("unavailable");
    expect(sightLimit(scattered, 20, -1.7, 0)).toBe("unavailable");
    for (const loss of [{ sky: null }, { visibilitySm: null }, { daylight: null }]) {
      expect(sightLimit(read(withChanges(loss))[0], 5, 1.7, 0)).toBe("unavailable");
    }
    expect(sightLimit(read(withChanges({ visibilitySm: 0 }))[0], 5, 1.7, 0)).toBe("beyond-range");
    expect(sightLimit(read(withChanges({ daylight: false }))[0], 5, 1.7, 0)).toBe("unsupported");
  });
});

describe("the observation actually heard", () => {
  it("pins an interrupted copy across a midnight update without filling any answers", () => {
    const timeline = read(changing);
    const first = weatherAt(timeline, 19)!;
    expect(first.report).toMatchObject({ revision: 1, day: 0, time: "2359Z", code: "A", visibilitySm: 10 });
    const now = weatherAt(timeline, 20)!;
    expect(now.report).toMatchObject({ revision: 2, day: 1, time: "0000Z", code: "B", visibilitySm: 6 });
    expect(now.view).toMatchObject({ ceilingFtMsl: 2300 });
    expect(now.motion).toMatchObject({ kind: "suspend" });
    const copy = copyWeather(first.report, "  A 2359 29.29  ");
    expect(copy.received.altimeterInHg).toBe(29.92);
    expect(copy.notes).toBe("  A 2359 29.29  ");
    expect(now.report.altimeterInHg).toBe(30.02);
    expect(Object.isFrozen(copy.received.wind)).toBe(true);
    expect(weatherAt(timeline, 72000)).toBe(now);
    expect(weatherAt(read(changing), 19)).toEqual(first);
    for (const tick of [-1, 2.5, Infinity]) expect(weatherAt(timeline, tick)).toBeNull();
  });

  it("does not replace wind after a notice-only update or hide a change inside rounding", () => {
    const plan = { startUtcSec: 0, issues: [276, 276, 277].map((fromTrueDeg, i) => ({
      tick: i * 20, conditions: { ...weather, revision: i + 1, notice: i ? "Birds" : "",
        wind: { kind: "directional", fromTrueDeg, speedKt: 10 } },
    })) };
    const [a, b, c] = read(plan);
    expect(a.report.wind).toEqual(c.report.wind);
    expect(b.motion).toEqual(a.motion);
    expect(b.report.code).toBe("B");
    expect(c.motion).toMatchObject({ reason: "changing wind" });
    expect(c.sock).not.toEqual(a.sock);
  });

  it("refuses missing starts, inconsistent revisions, impossible settings and unordered events", () => {
    for (const invalid of [
      { ...calm, startUtcSec: 86400 }, { ...calm, issues: [] },
      { ...calm, issues: [{ tick: 1, conditions: weather }] },
      { ...calm, issues: [changing.issues[0], { ...changing.issues[1], tick: 0 }] },
      withChanges({ revision: 2 }), withChanges({ wind: undefined }), withChanges({ visibilitySm: Infinity }),
      withChanges({ altimeterInHg: 29.921 }), withChanges({ altimeterInHg: 1013 }),
    ]) expect(prepareWeather(invalid).ok).toBe(false);
  });
});

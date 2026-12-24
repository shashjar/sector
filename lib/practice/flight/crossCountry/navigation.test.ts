import { expect, it } from "vitest";
import { mill, origin } from "./copper/field";
import { bearing, beginLog, divert, estimate, forecast, mark, measureLog, reviewNavigation, sites, submitted } from "./navigation";

it("measures reference legs independently of the cruise controls and radio", () => {
  // Distances in NM, true degrees, seconds, liters. 45 m/s, 18 L/h.
  const cases = [
    ["dam", "viaduct", 2.915766739, 0, 120, .6],
    ["viaduct", "quarry", 5.083171128, 100.378880422, 209.200731769, 1.046003659],
    ["dam", "southFork", 8, 180, 329.244444444, 1.646222222],
    ["southFork", "mill", Math.sqrt(50), 171.869897646, 291.013724168, 1.455068621],
  ] as const;
  for (const [from, to, distance, heading, seconds, fuel] of cases) {
    const plan = forecast(sites[from].point, to)!;
    expect(plan.distanceNm).toBeCloseTo(distance, 8);
    expect(plan.degreesTrue).toBeCloseTo(heading, 8);
    expect(plan.magnetic).toBeCloseTo((heading + 357) % 360, 8);
    expect(plan.minutes * 60).toBeCloseTo(seconds, 8);
    expect(plan.fuelL).toBeCloseTo(fuel, 8);
  }
  expect(forecast(mill, "mill")).toBeNull();
  expect(bearing(origin, "copper")).toEqual({ distanceNm: 0, degreesTrue: null, magnetic: null });
  const local = bearing(mill, "copper");
  expect(local.distanceNm).toBe(5);
  expect(local.degreesTrue).toBeCloseTo(36.869897646, 8);
  expect(local.magnetic).toBeCloseTo(33.869897646, 8);
  expect(bearing(mill, "alder").distanceNm).toBeCloseTo(Math.sqrt(490), 9);
});

it("marks the closest observed pass separately from claims, revisions and later movement", () => {
  let log = beginLog(100, sites.dam.point, 72);
  const first = { fix: "viaduct", eastNm: -8, northNm: -5, minutes: 2, fuelL: .6 } as const;
  expect(estimate(log, { ...first, eastNm: NaN })).toBe(log);
  log = estimate(log, first);
  log = estimate(log, { ...first, northNm: -6 });
  log = measureLog(log, 2500, [-14816 + 470, -5712], 71.28);
  log = mark(log, { fix: "viaduct", seen: true });
  log = measureLog(log, 2600, [-14816 + 500, -5712], 71.1);
  const visible = submitted(log);
  expect(visible.estimates.map(e => e.northNm)).toEqual([-5, -6]);
  expect(JSON.stringify(visible)).not.toMatch(/distanceM|position|closest|missNm|passed|status|rangeNm/);
  const result = reviewNavigation(log);
  expect(result.legs[0].status).toBe("missed");
  expect(result.legs[0].observed?.minutes).toBe(2);
  expect(result.legs[0].observed?.fuelL).toBeCloseTo(.72, 9);
  expect(result.marks[0].rangeNm).toBeCloseTo(470 / 1852);
  expect(result.estimates.map(e => e.errorNm)).toEqual([1, 0]);
  expect(result.estimates[0].observed).toBeNull();
  expect(result.legs[1].status).toBe("open");
  const changed = divert(log, "Close the old plan.");
  expect(changed.now).toBe(log.now);
  expect(reviewNavigation(changed).legs[1].status).toBe("discontinued");
  expect(reviewNavigation(changed).legs[2].from).toBe(log.now);
  expect(estimate(changed, first)).toBe(changed);
  expect(divert(changed, "Same destination")).toBe(changed);
});

it("keeps fixes in route order and measures the full first reporting pass", () => {
  // Inbound to the viaduct we pass due west of the quarry. That earlier
  // sample is closer to the quarry than the viaduct, but not on leg two.
  let log = beginLog(0, sites.dam.point, 72);
  log = measureLog(log, 1646, [-14816, -7408], 71.5885);
  log = measureLog(log, 2400, sites.viaduct.point, 71.4);
  expect(reviewNavigation(log).legs[1].closest.tick).toBe(2400);
  const [x, y] = sites.quarry.point;
  // Cross the perpendicular obliquely, then get closer before leaving.
  log = measureLog(log, 6600, [x + 120, y + 320], 70.35);
  log = measureLog(log, 6720, [x + 130, y + 15], 70.32);
  log = measureLog(log, 7000, [x + 680, y - 40], 70.25);
  log = measureLog(log, 7600, [x, y], 70.1);
  expect(reviewNavigation(log).legs[1].closest.tick).toBe(6720);
});

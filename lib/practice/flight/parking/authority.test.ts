import { expect, it } from "vitest";
import {
  acknowledge, checkAction, clearances, closeMovement, consume, deliver, foxtrotStop, issue, readClearance,
  type ClearanceLedger,
} from "../clearances";
import { field, type Point } from "../fixtures/localLesson";

const stopped = ([eastM, northM]: Point, headingTrueDeg = 180) => ({ eastM, northM, speedMps: 0, headingTrueDeg });
const merge = stopped(foxtrotStop, 270);
const { inDelta, inEcho, altDelta, altEcho } = clearances;

it.each([
  [inDelta, altDelta, altEcho, field.points.dClear, field.points.eClear],
  [inEcho, altEcho, altDelta, field.points.eClear, field.points.dClear],
] as const)("requires a matching exit and a fresh, stopped amendment for $0.revision", (route, alternate, wrong, exit, other) => {
  const here = stopped(exit);
  const empty: ClearanceLedger = [];
  for (const pose of [undefined, stopped(other), { ...here, headingTrueDeg: NaN }, { ...here, speedMps: 0.001 }]) {
    expect(issue(empty, route, pose)).toBe(empty);
  }
  for (const change of [
    { aircraft: "N743KT" }, { channelKHz: 119850 }, { station: "Tower" }, { actions: clearances.G1.actions },
  ]) expect(issue(empty, { ...route, ...change }, here)).toBe(empty);

  const [leave, west, home] = route.actions;
  const initial = issue(empty, structuredClone(route), here);
  expect(initial[0].instruction).toBe(route);
  const heard = deliver(initial, route, "received");
  expect(consume(heard, route, leave)).toBe(heard);
  const ready = acknowledge(heard, route);
  expect(consume(ready, route, west)).toBe(ready);
  const south = consume(ready, route, leave);
  expect(issue(south, alternate, merge)).toBe(south);
  const taxi = consume(south, route, west);
  expect(issue(taxi, wrong, merge)).toBe(taxi);
  for (const pose of [undefined, here, { ...merge, speedMps: 0.001 }, { ...merge, headingTrueDeg: 90 }]) {
    expect(issue(taxi, alternate, pose)).toBe(taxi);
  }
  const parked = consume(taxi, route, home);
  expect(issue(parked, alternate, merge)).toBe(parked);

  const updated = issue(taxi, alternate, merge);
  expect(updated[0]).toMatchObject({ next: 2, retiredBy: alternate.revision });
  const gap = deliver(updated, alternate, "blocked");
  expect(consume(gap, route, home)).toBe(gap);
  expect(readClearance(gap)).toEqual({ status: "clarify", prompt: "Ask the controller to say again." });
  expect(deliver(gap, alternate, "received", 1)).toBe(gap);
  const retry = acknowledge(deliver(gap, alternate, "received", 2), alternate);
  expect(checkAction(retry, route, home)).toBe("not-issued");
  expect(checkAction(retry, alternate, home)).toBe("not-issued");
  const action = alternate.actions[0];
  expect(checkAction(retry, alternate, action)).toBe("available");
  const used = consume(retry, alternate, action);
  expect(checkAction(used, alternate, action)).toBe("used");
  expect(issue(used, route, here)).toBe(used);
  expect(readClearance(closeMovement(retry)).status).toBe("none");
});

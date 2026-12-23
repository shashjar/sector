import { expect, it } from "vitest";
import { callText, compareReports, directions, lastReports, rounds } from "./traffic";

it("keeps the three rounds short and the captions consistent with the board", () => {
  expect(rounds.map(round => round.calls.length)).toEqual([2, 3, 5]);
  const calls = rounds.flatMap(round => round.calls);
  expect(new Set(calls.map(call => call.area))).toEqual(new Set(directions));
  for (const call of calls) {
    expect(callText(call)).toContain(`${call.aircraft}, ${call.area.toLowerCase()} of the field`);
  }
});

it("uses the latest report for each aircraft through the current call only", () => {
  const { calls } = rounds[2];
  const snapshot = lastReports(calls.slice(0, 3));
  expect(snapshot).toEqual([
    { aircraft: "Heron", area: "Southwest", number: 1 },
    { aircraft: "Swift", area: "East", number: 2 },
    { aircraft: "Kite", area: "Northwest", number: 3 },
  ]);
  expect(lastReports(calls)).toEqual([
    { aircraft: "Heron", area: "South", number: 4 },
    snapshot[1],
    { aircraft: "Kite", area: "West", number: 5 },
  ]);
});

it("withholds feedback on incomplete attempts and accepts an explicit uncertainty", () => {
  const { calls } = rounds[1];
  expect(compareReports(calls, {})).toBeNull();
  expect(compareReports(calls, { Swift: "North" })).toBeNull();
  expect(compareReports(calls, { Swift: "North", Kite: "Unsure" })).toEqual([
    { aircraft: "Swift", choice: "North", area: "Northeast", earlierCall: 1, number: 3 },
    { aircraft: "Kite", choice: "Unsure", area: "East", earlierCall: null, number: 2 },
  ]);
});

it("keeps overlapping guesses separate and never credits another aircraft's report", () => {
  const { calls } = rounds[1];
  const guesses = Object.freeze({ Swift: "East", Kite: "East" } as const);
  expect(compareReports(calls, guesses)).toEqual([
    { aircraft: "Swift", choice: "East", area: "Northeast", earlierCall: null, number: 3 },
    { aircraft: "Kite", choice: "East", area: "East", earlierCall: null, number: 2 },
  ]);
});

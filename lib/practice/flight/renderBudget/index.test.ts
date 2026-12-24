import { expect, it } from "vitest";
import { renderBudget } from ".";

function bench() {
  const budget = renderBudget();
  let t = 0;
  const level = (idle = 0, inspecting = false) => budget.begin(t += idle, inspecting);
  const finish = (cost: number, queued = true, inspecting = false) => budget.complete(t, t += cost, inspecting, queued);
  return { level, finish };
}

it("reduces decoration before antialiasing, preserves inspection and recovers after 45 quick pictures", () => {
  const { level, finish } = bench();
  finish(34);
  expect(level()).toBe("full");
  finish(35);
  expect(level()).toBe("plain");
  finish(90);
  expect(level()).toBe("plain");
  finish(91);
  expect(level(800)).toBe("economy");
  expect(level(0, true)).toBe("full");
  expect(finish(900, true, true)).toBe(false);
  for (let i = 0; i < 44; i++) {
    expect(level()).toBe("economy");
    finish(25);
  }
  expect(level()).toBe("economy");
  finish(25);
  expect(level()).toBe("full");
});

it("resets a cold outlier after idle and sustained pressure after a longer idle", () => {
  const { level, finish } = bench();
  finish(1000);
  expect(level(401)).toBe("full");
  finish(100);
  finish(100);
  finish(100);
  expect(level(2000)).toBe("economy");
  finish(110);
  expect(level(2001)).toBe("full");
});

it("demands consecutive superseded pictures over budget at the lowest setting", () => {
  const { level, finish } = bench();
  expect(finish(500)).toBe(false);
  for (const [cost, queued, inspection] of [[250, true, false], [400, false, false], [500, true, true]] as const) {
    for (let i = 0; i < 4; i++) expect(finish(275)).toBe(false);
    expect(finish(cost, queued, inspection)).toBe(false);
  }
  for (let i = 0; i < 4; i++) expect(finish(251)).toBe(false);
  expect(level()).toBe("economy");
  expect(finish(251)).toBe(true);
});

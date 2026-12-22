import { describe, expect, it } from "vitest";
import { createDrill } from "./drill";

describe("five-minute practice drill", () => {
  it("counts only running time even with an interrupted or delayed clock refresh", () => {
    let now = 0;
    const drill = createDrill("Taxi", () => now);
    now += 20_000;
    expect(drill.remaining()).toBe(300_000);
    drill.setRunning(true);
    now += 90_500;
    drill.setRunning(false);
    now += 900_000;
    drill.setRunning(false);
    expect(drill.remaining()).toBe(209_500);
    drill.setRunning(true);
    now += 209_499;
    expect(drill.remaining()).toBe(1);
    now += 1;
    expect(drill.remaining()).toBe(0);
    now += 30_000;
    drill.setRunning(true);
    expect(drill.remaining()).toBe(0);
  });

  it("handles repeated resume events and starts new attempts independently", () => {
    let now = 40_000;
    const drill = createDrill("Shutdown", () => now);
    drill.setRunning(true);
    now += 16_250;
    drill.setRunning(true);
    const another = createDrill("Shutdown", () => now);
    another.setRunning(true);
    now += 12_750;
    expect(drill.remaining()).toBe(271_000);
    expect(another.remaining()).toBe(287_250);
  });
});

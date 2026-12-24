import { describe, expect, it } from "vitest";
import { changeStack, stackPositions, startStack } from "../indications/stack";
import { startCom } from "../com";
import { atStop, isControl, positionLabel, turning } from ".";

describe("Alder Bend controls in the captured cap frame", () => {
  it("counts only complete detents through north, across the seam, and on reversal", () => {
    const turn = turning("com2-inner", 0, 174);
    expect(turn(179)).toEqual([]);
    expect(turn(-172)).toEqual([]);
    expect(turn(-171)).toEqual([{ kind: "turn", id: "com2-inner", direction: 1 }]);
    expect(turn(159)).toEqual(Array(2).fill({ kind: "turn", id: "com2-inner", direction: -1 }));
    expect(turn(170)).toEqual([]);
    expect(turn(168)).toEqual([]);
    expect(turn(174)).toHaveLength(1);
    const fine = turning("nav-inner", 330, -16);
    expect(fine(14)).toEqual(Array(2).fill({ kind: "turn", id: "nav-inner", direction: 1 }));
  });

  it("requires a bearing after the center, invalid coordinates or an ambiguous jump", () => {
    const turn = turning("com1-outer", 0, null);
    for (const value of [122, -55, -51, null, 178, NaN, 15, 17]) expect(turn(value)).toEqual([]);
    expect(turn(31)).toHaveLength(1);
    expect(isControl("toString")).toBe(false);
    expect(isControl(1)).toBe(false);
  });

  it("stops against the mechanical limit without building up dead travel", () => {
    const mode = turning("mode", -45, -25);
    expect(mode(-80)).toEqual([]);
    expect(mode(10)).toHaveLength(2);
    expect(mode(75)).toEqual([]);
    expect(mode(30)).toEqual([{ kind: "turn", id: "mode", direction: -1 }]);
    expect(atStop("mic", -22.5, -1)).toBe(true);
    const mic = turning("mic", -22.5, 0);
    expect(mic(90)).toHaveLength(1);
    expect(mic(45)).toHaveLength(1);
  });

  it("sweeps volume through all 101 positions without an unbounded event burst", () => {
    const start = startStack(startCom("cruise"));
    let s = start;
    const turn = turning("volume", stackPositions(start).volume, 0);
    const sweep = (d: number, value: number) => {
      const next = turn(d);
      expect(next).toEqual([{ kind: "com", action: { kind: "volume", volume: value } }]);
      s = changeStack(s, next[0]);
      expect(s.com.audio.volume).toBe(value);
    };
    sweep(-100, 0);
    expect(turn(-110)).toEqual([]);
    for (let pct = 1; pct <= 100; pct++) sweep(-110 + 2.7 * pct, pct);
    expect(turn(-150)).toEqual([]);
    sweep(110, 63);
  });

  it("identifies draft insertion separately from the loaded leg", () => {
    const cursor = { fix: "DAM", before: 1, leg: null, loadIssue: null, supported: false };
    expect(positionLabel(cursor, 1)).toBe("End");
    expect(positionLabel(cursor, 2)).toBe("At 2");
    expect(positionLabel({ ...cursor, before: null, leg: 0 }, 2)).toBe("Leg 1");
  });
});

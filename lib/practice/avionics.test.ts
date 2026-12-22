import { describe, expect, it } from "vitest";
import {
  changeOrder, discardEdits, discrepancy, enterCode, exercise, freshPanel, gpsIssue,
  insert, loadRoute, mhz, parseChannel, receivers, specialCode, swap, tune, waypoint,
} from "./avionics";

describe("simulated COM channels", () => {
  it("round trips all 760 channels with independent dial wrap and reversible swaps", () => {
    for (let n = 118000; n <= 136975; n += 25) {
      const radio = { active: 125300, standby: mhz(n) };
      expect(parseChannel(radio.standby)).toBe(n);
      expect(swap(swap(radio))).toEqual(radio);
      for (const dial of ["MHz", "kHz"] as const) {
        const next = tune(radio, dial, 1);
        expect(next.active).toBe(radio.active);
        const target = parseChannel(next.standby)!;
        if (dial === "MHz") expect(target % 1000).toBe(n % 1000);
        else expect(Math.floor(target / 1000)).toBe(Math.floor(n / 1000));
        expect(tune(next, dial, -1)).toEqual(radio);
      }
    }
    const edge = { active: 118100, standby: "136.975" };
    expect(tune(edge, "MHz", 1).standby).toBe("118.975");
    expect(tune(edge, "kHz", 1).standby).toBe("136.000");
  });

  it("accepts exact channels and blocks ambiguous or malformed entries without rounding", () => {
    for (const valid of ["122.45", "122.450", " 122450 "]) expect(parseChannel(valid)).toBe(122450);
    expect(parseChannel("118")).toBe(118000);
    for (const standby of ["", "118.", "117.975", "137.000", "122.455", "122.4501", "12e3", "1184500", "119,7", "122.45 MHz"]) {
      const radio = { active: 120050, standby };
      expect(parseChannel(standby)).toBeNull();
      expect(swap(radio)).toBe(radio);
      expect(tune(radio, "MHz", -1)).toBe(radio);
    }
  });

  it("always receives the MIC channel with independent additional monitoring and no duplicate routes", () => {
    const { audio } = freshPanel();
    expect(receivers(audio)).toEqual([2]);
    audio.monitor[2] = true;
    expect(receivers(audio)).toEqual([2]);
    audio.mic = 1;
    expect(receivers(audio)).toEqual([1, 2]);
    audio.monitor[2] = false;
    expect(receivers(audio)).toEqual([1]);
  });
});

describe("transponder", () => {
  it("keeps partial entry separate, supports corrections and retains leading zeroes", () => {
    const { xpdr } = freshPanel();
    for (const invalid of ["8", "9", "-", "00", "a"]) expect(enterCode(xpdr, invalid)).toBe(xpdr);
    const pending = enterCode(enterCode(xpdr, "0"), "7");
    expect(pending).toEqual({ ...xpdr, pending: "07" });
    expect(enterCode(pending, "cancel")).toEqual(xpdr);
    const edited = enterCode(pending, "clear");
    expect(edited.pending).toBe("0");
    expect(["4", "5", "6"].reduce(enterCode, edited)).toEqual({ ...xpdr, code: "0456" });
  });

  it("flags special codes and series described in AIM 4-1-20", () => {
    for (const code of ["7500", "7600", "7612", "7677", "7700", "7777"]) expect(specialCode(code)).toBe(true);
    for (const code of ["7501", "7577", "1200", "4632"]) expect(specialCode(code)).toBe(false);
  });
});

describe("GPS drafts and loaded routes", () => {
  it("accepts practice labels, rejects invalid entries, and caps draft length", () => {
    expect(waypoint(" a21 ")).toBe("A21");
    for (const bad of ["", "X", "1X", "ABC,DEF", "ABC DEF", "ABCDEFG", "KSQL"]) expect(waypoint(bad)).toBeNull();
    let { gps } = freshPanel();
    expect(insert(gps, "1X")).toBe(gps);
    for (let n = 0; n < 8; n++) gps = insert(gps, "A" + n);
    expect(insert(gps, "A9")).toBe(gps);
  });

  it("loads in order, preserves the old route during edits and can revert at any time", () => {
    const { gps } = freshPanel();
    expect(loadRoute(gps)).toBe(gps);
    const loaded = loadRoute(["HOME", "LAKE", "FIELD"].reduce(insert, gps));
    const draft = insert({ ...loaded, before: 2 }, "RIDGE");
    expect(draft.loaded).toEqual(["HOME", "LAKE", "FIELD"]);
    expect(draft.draft).toEqual(["HOME", "LAKE", "RIDGE", "FIELD"]);
    expect(draft.before).toBeNull();
    expect(discardEdits(draft)).toEqual(loaded);
    const revised = loadRoute(draft);
    expect(revised.loaded).toEqual(draft.draft);
    expect(changeOrder(revised, 0, -1)).toBe(revised);
    const moved = changeOrder(revised, 1, 1);
    expect(moved.draft).toEqual(["HOME", "RIDGE", "LAKE", "FIELD"]);
    expect(changeOrder(moved, 1, "remove").draft).toEqual(loaded.loaded);
    expect(revised.loaded).toEqual(draft.draft);
  });

  it("allows round trips and declines to apply pending text or duplicate legs", () => {
    const { gps } = freshPanel();
    const circuit = ["HOME", "LAKE", "HOME"].reduce(insert, gps);
    expect(gpsIssue(circuit)).toBeNull();
    for (const invalid of [insert(circuit, "HOME"), { ...circuit, entry: "NOTSET" }, { ...circuit, entry: "?" }]) {
      expect(gpsIssue(invalid)).not.toBeNull();
      expect(loadRoute(invalid)).toBe(invalid);
    }
  });
});

it("rechecks previous instruments throughout the guided task, including after amendments", () => {
  const panel = freshPanel();
  const { com, audio } = panel;
  for (const step of exercise.keys()) expect(discrepancy(panel, step)).not.toBeNull();
  com[1].standby = "122.450";
  expect(discrepancy(panel, 0)).toBeNull();
  com[1] = swap(com[1]);
  audio.mic = 1;
  audio.monitor[2] = true;
  expect(discrepancy(panel, 1)).toBeNull();
  panel.xpdr = { code: "4632", mode: "ALT", pending: "" };
  expect(discrepancy(panel, 2)).toBeNull();
  panel.gps = loadRoute(["HOME", "LAKE", "FIELD"].reduce(insert, panel.gps));
  expect(discrepancy(panel, 3)).toBeNull();
  panel.gps = insert({ ...panel.gps, before: 2 }, "RIDGE");
  expect(discrepancy(panel, 4)?.panel).toBe("gps");
  panel.gps = loadRoute(panel.gps);
  expect(discrepancy(panel, 4)).toBeNull();
  com[2] = swap(tune(com[2], "kHz", 1));
  audio.mic = 2;
  audio.monitor[1] = true;
  expect(discrepancy(panel, 5)).toBeNull();
  panel.xpdr.pending = "2";
  expect(discrepancy(panel, 5)?.panel).toBe("xpdr");
  audio.volume = 0;
  expect(discrepancy(panel, 5)?.panel).toBe("radios");
});

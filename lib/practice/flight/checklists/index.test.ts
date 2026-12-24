import { expect, it } from "vitest";
import { compare } from "../../flows";
import { panelSample } from "../interior/panel";
import { coldSystems } from "../systems";
import {
  beforeStart, beginChecklist, changeChecklist as act, display, draftLimit, observeChecklist as feed, recheckNotice, status,
  type Attempt, type Card, type Command, type Observations,
} from ".";

const cold = { parkingBrake: true, avionics: coldSystems().controls.avionics, rpm: panelSample("cold").rpm };
const fresh = () => beginChecklist(beforeStart, cold);
const edit = (text: string, start = 0, end = start): Command => ({ kind: "edit", text, start, end });
const go = (index: number): Command => ({ kind: "go", index });
const verify = (s: Attempt): Command => ({ kind: "check", index: s.cursor, revision: s.revision });
const check = (s: Attempt) => act(s, verify(s));
const blank = () => act(act(fresh(), { kind: "reveal" }), { kind: "begin" });

it("keeps the original words and caret through interruption before opening the reference", () => {
  const text = " Brake set \n\nMy own note\nTach reads zero";
  const draft = act(fresh(), edit(text, 2, 5));
  const pause = act(draft, { kind: "pause" });
  expect(act(pause, edit("replace"))).toBe(pause);
  expect(act(pause, { kind: "reveal" })).toBe(pause);
  const resumed = act(pause, { kind: "resume" });
  expect(resumed.selection).toEqual([2, 5]);
  expect(act(resumed, edit("x".repeat(draftLimit + 1)))).toBe(resumed);
  expect(act(resumed, edit("short", 7))).toBe(resumed);
  const revealed = act(resumed, { kind: "reveal" });
  expect(revealed.draft).toBe(text);
  expect(act(revealed, edit("new answer"))).toBe(revealed);
  expect(revealed.review.items).toEqual(["Brake set", "My own note", "Tach reads zero"]);
  expect(act(revealed, { kind: "begin" })).toBe(revealed);
  expect(check(revealed)).toBe(revealed);
});

it("keeps extra, missed and disputed memory independent from later verified observations", () => {
  const remembered = act(fresh(), edit("Brake set\nExtra line\nTach"));
  let s = act(remembered, { kind: "reveal" });
  for (const decision of ["recalled", "extra", "missed", "changed", "missed"] as const) {
    s = act(s, { kind: "judge", decision });
  }
  const { complete, pairs } = compare(s.sheet, s.review);
  expect(complete).toBe(true);
  expect(pairs.map(p => [p.kind, p.reference, p.memory])).toEqual([
    ["recalled", 0, 0], ["extra", null, 1], ["missed", 1, null], ["changed", 2, 2], ["missed", 3, null],
  ]);
  expect(act(s, { kind: "back" }).review.decisions).toHaveLength(4);
  const checking = act(s, { kind: "begin" });
  expect(checking.marks).toEqual([null, null, null, null]);
  const verified = check(act(checking, go(1)));
  expect(verified.marks).toEqual([null, "verified", null, null]);
  expect(verified.review).toBe(s.review);
  expect(status(verified, 3)).toBe("Open");
  const claim = check(act(verified, go(3)));
  expect(status(claim, 3)).toBe("Self-reported");
});

it("declaring nothing recalled creates only omissions", () => {
  const s = blank();
  expect(s.stage).toBe("check");
  expect(s.review.decisions.map(d => d.kind)).toEqual(Array(4).fill("missed"));
  expect(s.marks).toEqual([null, null, null, null]);
});

it("rejects a changed switch, then requires a fresh check even when it came back while folded", () => {
  const marked = check(act(check(blank()), go(1)));
  const paused = act(act(marked, go(2)), { kind: "pause" });
  const moved = feed(paused, { ...cold, avionics: true });
  expect(status(moved, 1)).toBe("Mismatch");
  const restored = feed(moved, cold);
  expect(restored.marks).toEqual(["verified", "stale", null, null]);
  for (const action of [go(0), verify(restored), { kind: "repeat" }, { kind: "back" }] as const) {
    expect(act(restored, action)).toBe(restored);
  }
  const resume = act(restored, { kind: "resume" });
  expect(resume.cursor).toBe(2);
  expect(status(resume, 1)).toBe("Recheck");
  const previous = act(resume, { kind: "back" });
  expect(act(previous, verify(marked))).toBe(previous);
  expect(check(previous).marks).toEqual(marked.marks);
  expect(check(feed(previous, { ...cold, avionics: true })).marks[1]).toBe("stale");
  expect(feed(marked, cold)).toBe(marked);
});

it("tracks every subset of coalesced setting changes independently of the self-report", () => {
  const all = [0, 1, 2, 3].reduce((s, i) => check(act(s, go(i))), blank());
  const keys = ["parkingBrake", "avionics", "rpm"] as const;
  for (let mask = 0; mask < 8; mask++) {
    const changed = keys.filter((_, index) => mask & (1 << index));
    const updated = feed(all, cold, changed);
    expect(updated.cursor).toBe(3);
    expect(updated.marks).toEqual([
      mask & 1 ? "stale" : "verified", mask & 2 ? "stale" : "verified",
      mask & 4 ? "stale" : "verified", "reported",
    ]);
  }
});

it("never substitutes a dark instrument, guessed switch or unobserved engine state for a reading", () => {
  const verified = check(act(blank(), go(2)));
  for (const rpm of [NaN, Infinity, -1, null]) {
    const lost = feed(verified, { ...cold, rpm });
    expect(status(lost, 2)).toBe("Unavailable");
    expect(check(lost)).toBe(lost);
    const regained = feed(lost, cold);
    expect(status(regained, 2)).toBe("Recheck");
    expect(recheckNotice(regained.marks[2])).toBe("Observation was interrupted.");
    expect(status(check(regained), 2)).toBe("Verified");
  }
  const incomplete = feed(blank(), { rpm: 0 } as Observations);
  expect(status(incomplete, 0)).toBe("Unavailable");
  expect(status(incomplete, 1)).toBe("Unavailable");
  expect(check(incomplete)).toBe(incomplete);
  expect(status(feed(verified, { ...cold, rpm: 0.01 }), 2)).toBe("Mismatch");
  expect(display(beforeStart.items[2], null)).toBe("Unavailable");
});

it("backtracks, repeats one check and restarts without touching the latest cockpit", () => {
  const first = check(blank());
  const second = check(act(first, go(1)));
  const repeat = act(second, { kind: "repeat" });
  expect(repeat.marks).toEqual(first.marks);
  expect(act(repeat, verify(second))).toBe(repeat);
  expect(act(repeat, go(99))).toBe(repeat);
  const moved = feed(repeat, { ...cold, parkingBrake: false });
  const restart = act(moved, { kind: "restart" });
  expect(restart).toMatchObject({ stage: "recall", cursor: 0, draft: "", marks: [null, null, null, null] });
  expect(restart.observed.parkingBrake).toBe(false);
  expect(status(restart, 0)).toBe("Mismatch");
});

it("pins the authored card and binds observations by source even in a different order", () => {
  const custom: Card = { ...beforeStart, items: [beforeStart.items[2], beforeStart.items[0]] };
  const entry = beginChecklist(custom, cold);
  expect(Object.isFrozen(entry.card.items[0])).toBe(true);
  const checked = check(act(act(entry, { kind: "reveal" }), { kind: "begin" }));
  expect(feed(checked, { ...cold, parkingBrake: false }).marks).toEqual(["verified", null]);
  expect(feed(checked, { ...cold, rpm: null }).marks).toEqual(["lost", null]);
  expect(() => beginChecklist({ ...custom, items: [] }, cold)).toThrow();
  expect(() => beginChecklist({ ...custom, items: [
    { title: "Dial", kind: "indication", source: "rpm", target: NaN },
  ] }, cold)).toThrow();
});

it("rejects an empty authored row before it can shift the memory comparison", () => {
  const items = [...beforeStart.items];
  items[1] = { ...items[1], title: "   " };
  expect(() => beginChecklist({ ...beforeStart, items }, cold)).toThrow(/Invalid fictional checklist/);
});

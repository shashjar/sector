import { expect, it } from "vitest";
import { observeHome, startHome } from "../homePhase";
import { navigation } from "./replay";
import { scanHome } from "./home";
import { limit, record, type Guidance, type Scan } from ".";

const fixture: Scan = {
  task: { id: "here", question: "What now?", hint: "Listen", example: "I'd review my plan." },
  yoke: "pilot", handling: false, radio: false,
  phase: "Hold", heard: null, aids: [], routing: "TX 119.850", panel: "Stopped",
};
function sample(mode: "independent" | "guided" = "guided") {
  const trace = record({ mode, scan: (scan: Scan) => scan }, "test", 0, 0);
  let tick = 0;
  let guide: Guidance;
  let seat = fixture;
  let writing = false;
  function refresh() {
    const moment = trace.sample(seat, tick, "steps", writing, null);
    guide = trace.guide(moment, action => { action(); refresh(); });
  }
  refresh();
  return {
    get guide() { return guide; },
    read: trace.review,
    move(update: Partial<Scan>, editing = false) {
      seat = { ...fixture, ...update };
      tick++;
      writing = editing;
      refresh();
    },
  };
}

it("exposes only the requested part of a question after a deliberate visit", () => {
  const a = sample();
  expect(a.guide.coach.cue).toBeNull();
  expect(a.read().coaching.some(e => e.kind === "question")).toBe(false);
  a.guide.show(true);
  const question = a.guide.coach;
  expect(question.cue).toBe("What now?");
  a.guide.request(question.ticket, "example");
  a.guide.answer(question.ticket, "  ");
  a.guide.answer(question.ticket, "x".repeat(401));
  expect(a.guide.response).toBeNull();
  expect(JSON.stringify(a.guide)).not.toMatch(/Listen|review my plan/);
  a.guide.answer(question.ticket, " My first try ");
  a.guide.request(question.ticket, "hint");
  expect(a.guide.coach.cue).not.toBe("Listen");
  a.guide.request(a.guide.coach.ticket, "hint");
  expect(a.guide.coach.cue).toBe("Listen");
  expect(a.guide.response).toBe(" My first try ");
  a.guide.request(a.guide.coach.ticket, "example");
  expect(a.guide.coach.cue).toBe("I'd review my plan.");
  a.guide.show(false);
  expect(a.guide.coach.cue).toBeNull();
  expect(a.read().coaching.filter(e => e.source === "instructor").map(e => e.kind))
    .toEqual(["question", "question", "hint", "example"]);
});

it("independent or occupied learners never receive a prompt or a stale answer", () => {
  const a = sample("independent");
  a.guide.show(true);
  const ticket = a.guide.coach.ticket;
  expect(a.guide.coach.cue).toBeNull();
  a.guide.answer(ticket, "Not an attempt");
  a.guide.request(ticket, "guided");
  expect(a.guide.coach.cue).toBe("What now?");
  const old = a.guide.coach.ticket;
  a.move({ radio: true });
  expect(a.guide.coach.cue).toBeNull();
  a.move({ handling: true });
  expect(a.guide.coach.cue).toBeNull();
  a.move({}, true);
  expect(a.guide.coach.cue).toBeNull();
  a.move({});
  a.guide.answer(old, "Late");
  expect(a.guide.response).toBeNull();
  a.guide.answer(a.guide.coach.ticket, "What I tried");
  a.move({ task: null });
  expect(a.guide.response).toBeNull();
  expect(a.guide.coach.cue).toBeNull();
});

it("records only observed cues and marks the gap without losing the original entry or help", () => {
  const a = sample();
  a.move({ aids: [{ type: "control", name: "Turn" }] });
  const before = a.read();
  for (let i = 0; i < limit; i++) a.move({ routing: "TX " + i });
  const after = a.read();
  expect(before.moments).toHaveLength(2);
  expect(after.moments).toHaveLength(limit);
  expect(after.began).toBe(0);
  expect(after.omitted).toBe(2);
  expect(after.assistance).toEqual([{ type: "control", name: "Turn" }]);
  expect(JSON.stringify(after)).not.toMatch(/What now|Listen|review my plan/);
  expect(JSON.stringify(after.moments)).not.toContain("task");
});

it("skips identical ATIS loops but keeps separate receipts of repeated controller words", () => {
  const a = sample();
  const partial = { tick: 1, channel: "124.600", text: "… calm …" };
  a.move({ heard: partial });
  a.move({ heard: { ...partial, tick: 2 } });
  a.move({ heard: { ...partial, tick: 2 }, phase: "Taxi" });
  a.move({ phase: "Taxi", aids: [{ type: "control", name: "Turn" }] });
  const heard = { tick: 5, channel: "121.700", text: "… short …" };
  a.move({ heard });
  a.move({ heard: { ...heard, tick: 6 } });
  a.move({ heard: { ...partial, tick: 7 } });
  expect(navigation(a.read().moments)).toEqual([
    { index: 0, label: "Hold" }, { index: 1, label: "124.600 · … calm …" },
    { index: 3, label: "Taxi" }, { index: 4, label: "Turn" },
    { index: 5, label: "121.700 · … short …" }, { index: 6, label: "121.700 · … short …" },
    { index: 7, label: "Last sample" },
  ]);
});

it("keeps pilot activity separate from hidden traffic, old grants and a receiver the pilot cannot hear", () => {
  const v = observeHome(startHome("ramp", { kind: "ready", trial: "normal" }).world!);
  if (v.stage !== "ramp") throw new Error("Wrong start");
  const first = scanHome(v);
  expect(first.task?.id).toBe("ramp");
  expect(first.handling).toBe(false);
  const hidden = { ...v.seat, busy: [119850] };
  expect(scanHome({ ...v, seat: hidden })).toEqual(first);
  const fragment = { tick: 1, channelKHz: 121700, text: "N734KT …", notice: "Transmission interrupted" } as const;
  const withReceipt = scanHome({ ...v, seat: { ...hidden, captions: [fragment], busy: [121700] } });
  expect(withReceipt.radio).toBe(true);
  expect(withReceipt.heard).toEqual({ tick: 1, channel: "121.700", text: "Transmission interrupted · N734KT …" });
  expect(JSON.stringify(withReceipt)).not.toMatch(/targets|ledger|tower|pending|revision/i);
});

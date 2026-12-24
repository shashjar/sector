import { expect, it } from "vitest";
import { blank, practiceCruise } from "../arrivalPrep";
import { Run, com, copy, flip, monitor, partial } from "../arrivalPrep/run.fixture";

it("distinguishes outside coverage, an unfinished line, a missed line and a clipped line", () => {
  const p = new Run();
  p.setup();
  p.at(220);
  expect(p.review.work).toMatchObject({ coverage: null, opportunity: null, reception: "unavailable" });
  p.at(221);
  expect(p.review.work).toMatchObject({ coverage: 221, opportunity: null, reception: "pending" });
  p.at(279);
  expect(p.review.work.reception).toBe("pending");
  p.at(280);
  expect(p.review.work).toMatchObject({ opportunity: 280, reception: "missed", firstFragment: null });
  p.at(1882, monitor(true));
  p.at(1940);
  expect(p.review.work).toMatchObject({ firstFragment: 1940, reception: "fragment" });
  expect(p.atis.at(-1)?.text).toBe("… 27.");
  p.at(2000);
  expect(p.review.firstReceived).toBe(2000);
  expect(p.review.work).toMatchObject({ reception: "received", unconfirmed: ["field", "code", "time", "wind", "visibility", "sky", "setting", "runway"] });
});

it("does not claim a second receiver was an option, even with the correct channels displayed", () => {
  const p = new Run("single");
  p.setup();
  p.at(161, monitor(true));
  p.at(1080);
  expect(p.review.work).toMatchObject({ concurrent: false, opportunity: 280, reception: "missed", traffic: "open" });
  expect(p.review.firstMonitor).toBeNull();
  expect(p.review.work.deferrals).toEqual([]);
});

it("keeps a reasoned deferral separate from traffic resolution and an absent explanation", () => {
  for (const trial of ["cruise", "traffic"] as const) {
    const p = new Run(trial);
    p.setup();
    p.at(1081, p.save({ ...blank, reason: "Check position, keep listening" }, true));
    p.at(1341, monitor(true));
    p.at(2001, monitor(false));
    p.at(2020, p.save({ ...copy, plan: "" }));
    p.handoff();
    const { work } = p.review;
    expect(work).toMatchObject({
      traffic: trial === "cruise" ? "resolved" : "open", blank: [], unconfirmed: [], plan: "open",
      deferrals: [{ tick: 1081, reason: "Check position, keep listening" }],
      periods: [{ start: 1001, end: trial === "cruise" ? 1340 : 2400, kind: "traffic" },
        { start: 2161, end: 2320, kind: "handoff" }],
    });
  }
  const p = new Run();
  p.at(1250, p.save(blank, true));
  expect(p.review.work.deferrals).toEqual([{ tick: 1250, reason: null }]);
});

it("exposes an unheard replacement only in review and ties an updated runway to the later ID", () => {
  const p = new Run("revision");
  p.setup();
  p.at(161, monitor(true));
  p.at(801, monitor(false));
  p.at(820, p.save());
  p.at(1200);
  expect(p.review.work).toMatchObject({ stale: false, plan: "consistent", unconfirmed: [], differences: [] });
  p.at(1201);
  expect(p.review.work).toMatchObject({ stale: true, plan: "revisit", differences: ["code", "time", "runway"] });
  expect(p.seat).not.toHaveProperty("work");
  p.at(1341, monitor(true));
  p.at(1540);
  expect(p.review.heard).toEqual([null, null, 1420, 1480, 1540, null]);
  expect(p.review.work).toMatchObject({ unconfirmed: ["field", "code", "time", "wind", "notice"] });
  p.at(1680);
  expect(p.review.heard[0]).toBe(1680);
  expect(p.review.work.stale).toBe(true);
});

it("keeps the original copy and its errors on the interruption line, before any later correction", () => {
  const p = new Run();
  p.setup();
  p.at(801, monitor(true));
  p.at(1081, monitor(false), p.save(partial, true));
  p.at(1341, monitor(true));
  p.at(2001, monitor(false));
  p.at(2020, p.save());
  p.handoff();
  const { work } = p.review;
  expect(work).toMatchObject({ stale: false, differences: [], unconfirmed: [], blank: [], plan: "consistent" });
  expect(work.copies).toMatchObject([
    { tick: 1081, deferred: true, changes: [{ field: "setting", from: "", to: "29.91" }] },
    { tick: 2020, deferred: false },
  ]);
  expect(work.copies[1].changes).toContainEqual({ field: "setting", from: "29.91", to: "29.92" });
  expect(work.weather.some(s => s.end === 1080)).toBe(true);
  expect(work.periods[0]).toMatchObject({ kind: "traffic", start: 1001, end: 1340 });
});

it("never credits a handoff or a weather line arriving in the first Tower transmission", () => {
  const p = new Run();
  p.setup();
  p.at(2180, monitor(true));
  p.at(2220);
  p.at(2221, flip(1), p.call("Alder Bend Tower N734KT inbound"));
  p.at(2300);
  expect(p.review.tick).toBe(2221);
  expect(p.review.firstReceived).toBeNull();
  expect(p.seat.captions.some(c => c.tick === 2280)).toBe(true);
  expect(p.review.handoff).toBeUndefined();
  expect(p.review.work.periods.at(-1)).toMatchObject({ kind: "handoff", start: 2161, end: 2220 });
  expect(p.review.work.weather.every(s => s.end < 2221)).toBe(true);
});

it("freezes assistance at actual roll application and never infers a reason or control takeover", () => {
  const p = new Run();
  p.at(1, { kind: "wingsLevel" });
  p.at(3);
  expect(p.review.work.wingsAt).toBeNull();
  p.at(7, { kind: "control", frame: { source: "touch", actions: [{ kind: "hold", control: "roll", value: .5 }] } });
  p.at(17, { kind: "control", frame: { source: "touch", actions: [{ kind: "hold", control: "roll", value: 0 }] } }, { kind: "wingsLevel" });
  p.at(40);
  expect(p.review.work.wingsAt).toBe(17);
  expect(p.review.work.deferrals).toEqual([]);
});

it("keeps an intact Center handoff received during a Tower call out of the pre-call record", () => {
  const p = new Run();
  p.at(1, com({ kind: "monitor", com: 1, on: true }));
  p.at(2221, com({ kind: "mic", com: 2 }), p.call("Tower inbound, Skyhawk 734KT"));
  p.at(2300);
  expect(p.review.handoff).toBeUndefined();
  expect(p.review.contact?.receipt.status).toBe("received");
  expect(p.seat.captions.at(-1)).toMatchObject({ tick: 2240, text: expect.stringContaining("contact Alder Bend") });
});

it("freezes the older page even if the pilot saves exactly on the revision tick", () => {
  const p = new Run("revision");
  p.setup();
  p.at(161, monitor(true));
  p.at(801, monitor(false));
  p.at(1201, p.save());
  expect(p.review.work).toMatchObject({ stale: true, differences: ["code", "time", "runway"] });
  expect(p.review.heard.every(d => d === null)).toBe(true);
});

it("will not label a banked airplane quiet cruise after the pilot lets go", () => {
  const p = new Run();
  const bank = (value: number) => ({ kind: "control", frame: { source: "touch",
    actions: [{ kind: "hold", control: "roll", value }] } } as const);
  p.at(800, bank(.5));
  p.at(840, bank(0));
  expect(p.seat.reading.readings.bankDeg).toBeGreaterThan(12);
  expect(practiceCruise(p.world)).toBeNull();
});

it("never refreshes old ATIS values by adding a reason, changing the plan or revising just one field", () => {
  const p = new Run("revision");
  p.setup();
  p.at(161, monitor(true));
  p.at(801, monitor(false));
  p.at(820, p.save());
  p.at(1202, p.save({ ...copy, reason: "Keep tracking traffic" }, true));
  expect(p.review.work.stale).toBe(true);
  p.at(1280, p.save({ ...copy, plan: "wait" }));
  expect(p.review.work.stale).toBe(true);
  p.at(1541, p.save({ ...copy, values: { ...copy.values, runway: "18" } }));
  expect(p.review.work.stale).toBe(true);
  p.at(1700, p.save({ ...copy, values: { ...copy.values, code: "Bravo", time: "1801Z", runway: "18" } }));
  expect(p.review.work.stale).toBe(false);
  expect(p.review.work.unconfirmed).toContain("code");
});

it("marks a traffic call in progress even if its receipt comes later", () => {
  const p = new Run();
  p.at(1, com({ kind: "monitor", com: 1, on: true }));
  p.at(1021, com({ kind: "mic", com: 2 }), p.call("Tower inbound, Skyhawk 734KT"));
  p.at(1100);
  expect(p.review.work.periods).toEqual([{ kind: "traffic", start: 1001, end: 1020 }]);
  expect(p.review.work.traffic).toBe("pending");
  expect(p.review.work.resolved).toBeNull();
});

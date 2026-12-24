import { expect, it } from "vitest";
import { advanceStation, key, startStation } from "./station";
import { overDam } from "../airwork/flight";
import { changeCom, type ComControl, routeCom } from "../com";
import { field } from "../fixtures/localLesson";
import { checkpoint, fork, frame, pause, resume, stepMs, submit } from "../session";
import {
  atis, blank, observePreparation, practiceCruise, reviewPreparation, startPreparation, tower, working,
  type Command, type Draft, type Trial,
} from ".";

const copy: Draft = {
  values: { field: "Alder Bend", code: "Alfa", time: "1800Z", wind: "Calm", visibility: "10", sky: "Clear",
    setting: "29.92", runway: "27", notice: "Birds near river" },
  plan: "27", reason: "",
};
const partial = { ...blank, values: { ...blank.values, setting: "29.91" }, reason: "Traffic first" };
const com = (action: ComControl): Command => ({ kind: "instrument", action: { kind: "com", action } });
const monitor = (on: boolean) => com({ kind: "monitor", com: 2, on });
const flip = (n: 1 | 2) => com({ kind: "transfer", com: n });
const stage = com({ kind: "standby", com: 1, value: "119.850" });
const readback = "Contact Alder Bend Tower 119.850, Skyhawk 734KT";

class Run {
  s: ReturnType<typeof startPreparation>;
  constructor(trial: Trial = "cruise") { this.s = startPreparation("demo", trial); }
  get world() { return this.s.world!; }
  get seat() { return observePreparation(this.world); }
  get review() { return reviewPreparation(this.world); }
  get com() { return this.seat.reading.readings.com; }
  get atis() { return this.seat.captions.filter(c => c.channelKHz === atis); }
  at(tick: number, ...commands: Command[]) {
    if (this.s.status !== "running") this.s = resume(this.s, 0);
    const step = () => { this.s = frame(this.s, this.s.anchor / 1000 + stepMs); };
    if (tick <= this.s.tick) throw new Error("Expected future tick");
    while (this.s.tick < tick - 1 && this.s.status === "running") step();
    if (this.s.status !== "running") throw new Error("Stopped at " + this.s.tick + " " + this.seat.stop);
    for (const c of commands) this.s = submit(this.s, this.s.ticket, c).session!;
    step();
  }
  setup() {
    this.at(40, stage);
    this.at(60, com({ kind: "tune", com: 2, dial: "kHz", direction: 1 }));
    this.at(100, flip(2));
  }
  call(text: string): Command { return { kind: "call", text, turn: this.seat.turn }; }
  save(draft = copy, deferred = false): Command { return { kind: "copy", draft, deferred, version: this.seat.notes.length }; }
  handoff(text = readback) {
    this.at(2240);
    this.at(2241, this.call(text));
    this.at(2341, flip(1));
    this.at(2400);
    this.at(2401, this.call("Alder Bend Tower, Skyhawk 734KT, inbound"));
  }
}

it("supports voluntary early prep, an actual traffic interruption and a distinct handoff", () => {
  const p = new Run();
  p.setup();
  p.at(161, monitor(true));
  p.at(279);
  expect(p.atis).toEqual([]);
  p.at(801, monitor(false));
  expect(p.atis.map(c => c.tick)).toEqual([280, 340, 400, 480, 540, 620, 680, 740, 800]);
  expect(p.atis[0].text).toBe("Altimeter 29.92.");
  p.at(820, p.save());
  p.at(1080);
  expect(p.seat.captions.at(-1)?.text).toContain("traffic near the dam");
  p.at(1101, p.call("Negative contact, N734KT"));
  p.at(1160);
  expect(p.seat.keyed).toBeUndefined();
  p.at(1340);
  expect(p.seat.captions.at(-1)?.text).toContain("no longer a factor");
  p.handoff();
  expect(routeCom(p.com).transmit).toEqual({ channelKHz: tower, com: 1 });
  expect(p.com.radio[1].standby).toBe("122.450");
  expect(p.seat.picture!.pose.positionM[1] - field.landmarks.dam[1]).toBeCloseTo(5402.25, 6);
  expect(p.review.flight.fuelL).toBeCloseTo(71.39975, 6);
  expect(p.review).toMatchObject({ firstStaged: 40, firstTuned: 100, firstMonitor: 161, firstReceived: 280,
    firstTower: 2401, tick: 2401, saved: { tick: 820, ...copy }, heard: [480, 540, 620, 280, 340, 400] });
  expect(p.review.reply).toMatchObject({ start: 2241, end: 2321 });
  expect(p.review.contact).toBeUndefined();
  p.at(2480);
  expect(p.s.reason).toBe("conflict");
  expect(p.review.contact?.receipt.status).toBe("received");
  expect(p.seat).not.toHaveProperty("clearance");
});

it("preserves a mistaken partial note, two simultaneous receipts and an edition gap", () => {
  const p = new Run("revision");
  p.setup();
  p.at(801, monitor(true));
  p.at(1080);
  expect(p.seat.captions.filter(c => c.tick === 1080).map(c => c.channelKHz)).toEqual([working, atis]);
  p.at(1081, monitor(false), p.save(partial, true));
  p.at(1341, monitor(true));
  p.at(1540);
  expect(p.atis.at(-1)?.text).toBe("Runway 18.");
  expect(JSON.stringify(p.seat)).not.toContain("Bravo");
  p.at(1680);
  expect(p.atis.at(-1)?.text).toBe("Alder Bend information Bravo 1801Z.");
  p.at(2001, monitor(false));
  const revised: Draft = { ...copy, values: { ...copy.values, runway: "18", code: "Bravo", time: "1801Z" }, plan: "wait" };
  p.at(2020, p.save(revised));
  expect(p.seat.notes).toEqual([{ ...partial, tick: 1081, deferred: true }, { ...revised, tick: 2020, deferred: false }]);
  expect(p.review.heard).toEqual([1680, 1740, 1420, 1480, 1540, 1600]);
});

it("cannot expose an unreceived new issue via any live seat field", () => {
  const [a, b] = [new Run(), new Run("revision")];
  for (const p of [a, b]) {
    p.setup();
    p.at(161, monitor(true));
    p.at(801, monitor(false));
    p.at(820, p.save());
    p.at(2000);
  }
  expect(b.seat).toEqual(a.seat);
  expect(b.review.heard).toEqual([null, null, null, null, null, null]);
  expect(b.review.current.values.runway).toBe("18");
  expect(b.review.saved?.values.runway).toBe("27");
});

it("allows reasoned deferral, even if traffic remains unresolved", () => {
  const p = new Run("traffic");
  p.setup();
  p.at(1081, p.save({ ...blank, reason: "Checking position, then traffic" }, true));
  p.at(1341, monitor(true));
  p.at(2001, monitor(false));
  p.at(2020, p.save({ ...copy, plan: "" }));
  expect(p.atis[0].tick).toBe(1420);
  expect(p.atis.at(-1)?.tick).toBe(2000);
  expect(p.seat.captions.some(c => c.text.includes("no longer"))).toBe(false);
  expect(p.seat.notes[0].reason).toContain("Checking position");
  expect(p.review.saved?.plan).toBe("");
});

it.each([[1881, "Runway 27."], [1882, "… 27."]] as const)("receives only actual words on a late join at %i", (tick, text) => {
  const p = new Run();
  p.setup();
  p.at(tick, monitor(true));
  p.at(2001, monitor(false));
  expect(p.atis.map(c => c.text)).toEqual([text, "Birds near river."]);
  expect(p.review.heard.slice(0, 5)).toEqual([null, null, null, null, tick === 1881 ? 1940 : null]);
});

it("keeps an unavailable receiver distinct from transmit selection and missed words", () => {
  const p = new Run("single");
  p.setup();
  p.at(161, monitor(true));
  p.at(801, monitor(false));
  expect(p.atis).toEqual([]);
  expect(p.review.firstMonitor).toBeNull();
  p.at(1001, flip(1));
  p.at(1081, flip(1));
  expect(p.seat.captions).toEqual([]);
  p.at(1340);
  expect(p.seat.captions.map(c => c.text)).toEqual(["Skyhawk 734KT, traffic no longer a factor."]);
});

it("keeps a blocked instruction unresolved even with exact words and a Tower transmission", () => {
  const p = new Run("overlap");
  p.setup();
  p.handoff();
  p.at(2480);
  expect(p.seat.captions.at(-1)).toMatchObject({ notice: "Transmission blocked", text: "" });
  expect(p.review.handoff?.receipt.status).toBe("blocked");
  expect(p.review.reply).toBeUndefined();
  expect(p.review.contact?.receipt.status).toBe("received");
});

it("retains partial calls through a pause, loses words after a retune and rejects old actions", () => {
  const p = new Run();
  p.setup();
  const save = p.save(partial, true);
  p.at(201, save, save);
  p.at(2240);
  const call = p.call(readback);
  p.at(2241, call);
  p.at(2280);
  const active = p.seat.keyed;
  p.s = pause(p.s, "typing");
  p.s = frame(p.s, 80_000);
  expect(p.s.tick).toBe(2280);
  expect(p.seat.keyed).toBe(active);
  p.at(2281, flip(1));
  p.at(2282, flip(1));
  p.at(2321, call, save);
  expect(p.seat.notes.length).toBe(1);
  expect(p.seat.calls.length).toBe(1);
  expect(p.seat.keyed).toBeUndefined();
  expect(p.review.reply).toBeUndefined();
  expect(p.review.working.at(-1)?.receipt.status).toBe("partial");
});

it.each(["Contact Tower 119.850, N743KT", "Contact Tower 119.825, N734KT",
  "Monitor Tower 119.850, Skyhawk 734KT", "Contact Tower 119.850 and climb, N734KT"])(
  "leaves this handoff unresolved · %s", text => {
    const p = new Run();
    p.setup();
    p.handoff(text);
    expect(p.review.reply).toBeUndefined();
  },
);

it("allows control during reception, resets springs, retains the tuned route and bars later copies", () => {
  const p = new Run();
  p.setup();
  p.at(161, monitor(true));
  p.at(241, { kind: "control", frame: { source: "touch", actions: [{ kind: "hold", control: "roll", value: .2 }] } });
  p.at(250);
  expect(p.seat.picture?.pose.bankDeg).toBeCloseTo(2);
  p.s = pause(p.s);
  expect(p.seat.settings.controls.roll).toBe(0);
  p.at(251, { kind: "wingsLevel" });
  p.at(280);
  expect(p.seat.picture?.pose.bankDeg).toBeCloseTo(0, 12);
  expect(p.atis[0].text).toBe("Altimeter 29.92.");
  p.handoff();
  p.at(2402, p.save(), flip(1));
  p.at(2480);
  expect(p.review.saved).toBeUndefined();
  expect(p.review.contact?.receipt.status).not.toBe("received");
  expect(p.world.station.air.tick).toBe(p.world.plane.vehicle.sample.tick);
});

it("cannot key a dark transmitter or recover lost words on power restoration", () => {
  const f = overDam();
  const com = f.indications.stack.com;
  const off = changeCom(com, { kind: "power", powered: false });
  let s = startStation();
  expect(key(s, { kind: "call", text: "Negative contact", turn: s.turn }, 1, off)).toBe(s);
  for (let i = 1; i <= 1080; i++) {
    s = advanceStation(s, "cruise", i, i < 1040 ? off : com, f.air).station;
  }
  expect(s.air.history.at(-1)?.text).toMatch(/^…/);
  expect(s.air.history.at(-1)?.text).not.toContain("734KT");
});

it("withholds the scripted resolution while closing", () => {
  const f = overDam();
  const com = f.indications.stack.com;
  let s = startStation();
  for (let i = 1; i <= 1340; i++) {
    s = advanceStation(s, "cruise", i, com, f.air).station;
  }
  expect(s.air.history.map(c => c.tick)).toEqual([1080]);
});

it("retries from the same mid-sentence sample with original radio, copy and new branch identity", () => {
  const p = new Run("revision");
  p.setup();
  p.at(161, monitor(true));
  p.at(820, p.save());
  p.at(839);
  expect(practiceCruise(p.world)).toBeNull();
  p.at(840);
  expect(practiceCruise(p.world)).toBe("quiet cruise");
  const point = checkpoint(p.s)!;
  const old = p.call("N734KT, request");
  const seat = p.seat;
  p.at(1500, p.save(partial));
  expect(practiceCruise(p.world)).toBeNull();
  p.s = fork(pause(p.s), point)!;
  expect(p.s.parent).toMatchObject({ tick: 840, branch: 0 });
  expect(p.seat).toEqual(seat);
  p.at(841, old);
  expect(p.seat.keyed).toBeUndefined();
  p.at(880);
  expect(p.atis.at(-1)?.text).toBe("Alder Bend information Alfa 1800Z.");
  expect(p.seat.notes).toHaveLength(1);
});

it("keeps facts at the first Tower attempt fixed during the rest of the transmission", () => {
  const p = new Run();
  // COM 2 starts active on Tower. Sending on it prematurely is possible.
  p.at(1, com({ kind: "mic", com: 2 }), p.call("Tower, N734KT"));
  p.at(2, stage, com({ kind: "tune", com: 2, dial: "kHz", direction: 1 }), flip(2), p.save());
  p.at(80);
  expect(p.s.reason).toBe("conflict");
  expect(p.review).toMatchObject({ tick: 1, firstTower: 1, firstStaged: null, firstTuned: null, firstMonitor: null });
  expect(p.review.saved).toBeUndefined();
  expect(p.review.contact?.receipt.status).not.toBe("received");
  expect(p.review.handoff).toBeUndefined();
});

it("a missed reply on ATIS cannot read back a handoff received on Working", () => {
  const p = new Run();
  p.setup();
  p.at(2240);
  p.at(2241, com({ kind: "mic", com: 2 }), p.call(readback));
  p.at(2320);
  expect(p.review.handoff?.receipt.status).toBe("received");
  expect(p.review.working.at(-1)?.transmission.channelKHz).toBe(atis);
  expect(p.review.working.at(-1)?.receipt.status).toBe("missed");
  expect(p.review.reply).toBeUndefined();
});

it("stops at the time limit with the actual interrupted words and last saved copy", () => {
  const p = new Run();
  p.at(2400, p.save(partial, true));
  expect(p.review.flight.fuelL).toBeCloseTo(71.40, 6);
  expect(p.seat.picture!.pose.positionM[1] - field.landmarks.dam[1]).toBeCloseTo(5400, 8);
  p.at(2981, p.call("Working, Skyhawk 734KT, say again"));
  p.at(3000);
  expect(p.s.reason).toBe("conflict");
  expect(p.seat.stop).toContain("window ended");
  expect(p.seat.keyed?.text).toBe("Working, Skyhawk 734KT, say again");
  expect(p.review.reply).toBeUndefined();
  expect(p.review.saved).toMatchObject({ tick: 2400, deferred: true, values: { setting: "29.91" } });
  expect(p.review.firstTower).toBeNull();
});

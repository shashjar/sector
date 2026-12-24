import { expect, it } from "vitest";
import { changeCom, startCom } from "../com";
import { centerWords, understand } from "./center";
import { type Destination, sites } from "./navigation";
import { advanceRadio, atDesk, changePlan, startRadio, transmit } from "./radio";
import { type Trial, weatherHistory } from "./weather";

function example(trial: Trial = "normal") {
  let radio = startRadio(0);
  let com = changeCom(startCom("cruise"), { kind: "standby", com: 2, value: "124.600" });
  com = changeCom(com, { kind: "transfer", com: 2 });
  com = changeCom(com, { kind: "monitor", com: 2, on: true });
  let d: Destination = "alder";
  const run = (count: number) => {
    for (let i = 0; i < count; i++) {
      const tick = radio.air.tick + 1;
      radio = advanceRadio(radio, {
        tick, age: tick, trial, destination: d, receding: true, com,
        point: d === "alder" ? sites.viaduct.point : sites.southFork.point,
      });
    }
  };
  const say = (text: string, turn = radio.turn) => {
    radio = transmit(radio, d, { kind: "call", text, turn }, radio.air.tick + 1, com);
    run(1);
    for (let i = 0; i < 500 && (radio.pilot || radio.prompt); i++) run(1);
  };
  return {
    run, say, get radio() { return radio; },
    desk() { return atDesk(radio, d); },
    copy() {
      const notes = { code: "Alfa", time: "", wind: "", altimeter: "", runway: "", notice: "" };
      radio = transmit(radio, d, { kind: "copy", notes, turn: radio.turn }, radio.air.tick + 1, com);
      run(1);
    },
    divert() { radio = changePlan(radio); d = "copper"; },
    mute(on: boolean) { com = changeCom(com, { kind: "volume", volume: on ? 0 : 35 }); },
    tune() {
      com = changeCom(com, { kind: "standby", com: 2, value: "125.325" });
      com = changeCom(com, { kind: "transfer", com: 2 });
    },
  };
}

it("requires a fresh Center exchange and separate report after a diversion with the same Alfa", () => {
  const x = example();
  x.run(2320);
  x.copy();
  expect(x.radio.desk.copies[0].reportId).not.toBeNull();
  x.say(centerWords.alder);
  expect(x.radio.transfer?.destination).toBe("alder");
  const oldTurn = x.radio.transfer;
  x.say(centerWords.alder);
  expect(x.radio.transfer).toBe(oldTurn);
  const old = x.radio.turn;
  x.divert();
  expect(x.radio.transfer).toBeNull();
  expect(x.desk().ground.copies).toEqual([]);
  expect(x.desk().ground.reportId).toBeNull();
  expect(x.desk().ground.journal.some(row => row.source === "atis")).toBe(false);
  x.say(centerWords.divert, old);
  expect(x.radio.requested).toBe("alder");
  x.say(centerWords.divert);
  expect(x.radio.heard?.destination).toBe("copper");
  x.say(centerWords.alder);
  expect(x.radio.transfer).toBeNull();
  x.say(centerWords.copper);
  expect(x.radio.transfer?.destination).toBe("copper");
  expect(x.radio.handoffs.map(h => h.destination)).toEqual(["alder", "copper"]);
  x.tune();
  x.run(480);
  x.copy();
  expect(x.radio.desk.copies.map(c => c.destination)).toEqual(["alder", "copper"]);
  expect(x.desk().ground.copies).toHaveLength(1);
  expect(x.radio.desk.copies[1].reportId).not.toBeNull();
});

it("separates a radio-first diversion from a new plan and requires a fresh handoff", () => {
  const x = example();
  x.run(2320);
  x.say(centerWords.divert);
  expect(x.desk().ground.notice).toContain("Card still shows Alder Bend");
  x.say(centerWords.copper);
  expect(x.radio.transfer).toBeNull();
  expect(x.desk().ground.notice).toContain("confirm again with Center");
  x.divert();
  expect(x.radio.transfer).toBeNull();
  expect(x.radio.heard).toBeNull();
  expect(x.desk().ground.notice).toBeNull();
  x.say(centerWords.divert);
  x.say(centerWords.copper);
  expect(x.radio.transfer?.destination).toBe("copper");
});

it("refuses a guessed handoff after a muted Center call and permits a fresh request", () => {
  const x = example();
  x.mute(true);
  x.run(2320);
  expect(x.radio.heard).toBeNull();
  expect(x.radio.calls.filter(c => c.speaker === "Center").every(c => c.status === "missed" && !c.text)).toBe(true);
  x.mute(false);
  x.say(centerWords.alder);
  expect(x.radio.transfer).toBeNull();
  x.say(centerWords.repeat);
  x.say(centerWords.alder);
  expect(x.radio.transfer?.destination).toBe("alder");
});

it("cannot read back an unavailable airport or speak an active runway after closure", () => {
  const x = example("closure");
  x.run(850);
  x.copy();
  x.run(1470);
  const { journal, copies } = x.desk().ground;
  expect(journal.find(row => row.id === copies[0].reportId)?.text).toContain("Alfa");
  expect(journal.findLast(row => row.source === "atis")?.text).toContain("Bravo");
  expect(x.desk().captions.some(c => c.text.includes("closes at 1804Z"))).toBe(true);
  x.say(centerWords.alder);
  expect(x.radio.transfer).toBeNull();
  x.run(3000);
  const latest = x.desk().captions.at(-1)!;
  expect(latest.text).toMatch(/Charlie.*closed/);
  expect(latest.text).not.toMatch(/null|in use/);
  expect(latest.notice).toBeNull();
});

it("does not authorize another airplane or ambiguous variants", () => {
  for (const text of ["N743KT, Tower 119.850", "N734KT N743KT, Tower 119.850", "Tower 119.850 negative N734KT",
    "Copper Lake Tower 119.850, N734KT", "Tower 119.850 118.650 N734KT", "Alder Bend Tower 119.850 N734KT hold"]) {
    expect(["other", "unclear"]).toContain(understand(text));
  }
});

it("separates a clipped Center frequency and a prior copied Alfa from complete receipt of Bravo", () => {
  const x = example("closure");
  x.run(1000);
  x.copy();
  x.run(250);
  x.mute(true);
  x.run(1200);
  expect(x.radio.desk.alder.weather.code).toBe("B");
  expect(x.radio.desk.alder.heard?.report.code).toBe("A");
  const reports = weatherHistory(x.radio.desk, 0);
  expect(reports[0].firstCopy).toBe(1001);
  expect(reports[1]).toMatchObject({ issuedAt: 1200, firstHeard: null, firstCopy: null });
  expect(JSON.stringify(x.desk())).not.toMatch(/1804Z|unavailable for arrival/);
  const normal = example();
  normal.run(2200);
  normal.mute(true);
  normal.run(100);
  const last = normal.radio.calls.at(-1);
  expect(last?.status).toBe("partial");
  expect(last?.text).not.toContain("119.850");
  normal.mute(false);
  normal.say(centerWords.alder);
  expect(normal.radio.transfer).toBeNull();
  expect(normal.radio.handoffs).toEqual([]);
  normal.say(centerWords.alder);
  expect(normal.radio.transfer?.destination).toBe("alder");
});

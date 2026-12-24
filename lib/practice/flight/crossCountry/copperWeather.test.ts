import { expect, it } from "vitest";
import { scheduleAirtime, startAirtime, stepAirtime } from "../airtime";
import { changeCom, startCom } from "../com";
import { services } from "./copper/field";
import { copperBroadcast } from "./copperWeather";

it("fits a full Copper report between loops and continues past the other field’s broadcast id", () => {
  const tuned = changeCom(startCom("cruise"), { kind: "standby", com: 1, value: "125.325" });
  const com = changeCom(tuned, { kind: "transfer", com: 1 });
  let air = scheduleAirtime(startAirtime(), {
    id: 23, source: "atis", tick: 1, channelKHz: 124600, text: "Alder Bend information Alfa.",
  }, com);
  for (let tick = 1; tick <= 480; tick++) air = stepAirtime(copperBroadcast(air, tick, com), tick, com).air;
  expect(air.lastId.atis).toBe(25);
  expect(air.pending).toEqual([]);
  expect(air.history).toHaveLength(2);
  expect(air.history[1].tick - air.history[0].tick).toBe(240);
  for (const caption of air.history) {
    expect(caption.channelKHz).toBe(services.atis.channelKHz);
    expect(caption.notice).toBeNull();
    expect(caption.text).toContain("Copper Lake information Alfa. 1800Z.");
  }
});

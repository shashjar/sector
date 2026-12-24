import { expect, it } from "vitest";
import { changeCom } from "../com";
import { reviewCrossCountry } from ".";
import { listen, station } from "./copper/radio";
import { encounter } from "./copper/traffic";
import { copperIssue } from "./copperWeather";
import { startTransit } from "./transit";
import { Pilot } from "./replay";

// Fly the entire diversion, then keep flying manually beyond Mill. The
// chart's 18,226 m radius is horizontal, relative to Copper, not Alder.
it("ends on the first unsupported Copper sample without a phantom ATIS or clock jump", () => {
  const p = new Pilot("closure");
  p.viaduct();
  p.divert(true);
  p.run(1, { kind: "course", magnetic: null });
  p.tune("118.650");
  p.run(1, { kind: "arrival" });
  const range = () => {
    const [x, y] = p.world.log.now.point;
    return Math.hypot(x + 7408, y + 31484);
  };
  expect(p.copper.plane.vehicle.mode).toBe("air");
  let previous = range();
  const radius = 18226;
  for (let i = 0; i < 14000 && range() <= radius && !p.copper.ended; i++) {
    previous = range();
    p.run(1);
  }
  expect(previous).toBeLessThanOrEqual(radius);
  expect(range()).toBeGreaterThan(radius);
  expect(range()).toBeLessThan(radius + 2.5);
  expect(p.session.status).toBe("paused");
  expect(p.seat.limitation).toMatch(/Copper Lake.*range/);
  const { radio, plane, traffic, events } = p.copper;
  const report = reviewCrossCountry(p.world);
  expect(radio.air.tick).toBe(p.tick);
  expect(radio.air.controller).toBeUndefined();
  expect(radio.grant).toBeNull();
  expect(radio.heardAt).not.toBeNull();
  expect(radio.heardAt).toBeLessThan(p.tick);
  expect(plane.vehicle.sample.indications.tick).toBe(p.tick);
  expect(traffic.targets.tick).toBe(p.tick);
  expect(events.at(-1)?.tick).toBe(p.tick);
  expect(report.navigation.last.tick).toBe(p.tick);
  expect(report.navigation.last.point).toEqual(plane.vehicle.sample.indications.positionM);
  expect(report.copper?.end).toBe("unsupported");
  expect(report.unresolved).toContain(p.seat.limitation);
}, 60_000);

it("withholds the final ATIS word when the carrier is lost on its last occupied tick", () => {
  const { radio, plane } = startTransit();
  let com = plane.vehicle.sample.indications.stack.com;
  com = changeCom(com, { kind: "standby", com: 2, value: "125.325" });
  com = changeCom(com, { kind: "transfer", com: 2 });
  com = changeCom(com, { kind: "monitor", com: 2, on: true });
  let receiver = station({ ...radio, plane, heardAt: null, issue: copperIssue })!;
  const fix = { phase: "arrival", mill: false, final: false, clear: false, inRange: true } as const;
  for (let tick = 1; tick < 208; tick++) receiver = listen(receiver, com, encounter(tick, 0), fix, false);
  expect(receiver.heardAt).toBeNull();
  expect(listen(receiver, com, encounter(208, 0), fix, false).heardAt).toBe(208);
  const lost = listen(receiver, com, encounter(208, 0), { ...fix, inRange: false }, false);
  expect(lost.heardAt).toBeNull();
  expect(lost.captions.at(-1)).toMatchObject({ tick: 208, notice: "Transmission interrupted" });
  expect(lost.captions.at(-1)?.text).toMatch(/north of the …$/);
});

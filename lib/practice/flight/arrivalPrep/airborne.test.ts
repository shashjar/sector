import { expect, it } from "vitest";
import { overDam } from "../airwork/flight";
import { startCockpit, type CockpitCommand } from "../cockpit";
import { pilotControl, stepAirborne, type Plane } from "../outboundPhase/aircraft";

const plane: Plane = {
  vehicle: { mode: "air", sample: overDam() },
  manual: { ...startCockpit("ready").manual, parkingBrake: false },
  assist: null, look: 0, pending: {}, enteredAt: null, rollAt: null, releaseAt: null,
  turning: false, leveling: false, reject: false, limited: false,
};

it("advances cruise on one sample without manufacturing a departure station", () => {
  if (plane.vehicle.mode !== "air") throw new Error();
  const old = plane.vehicle.sample;
  const next = stepAirborne(plane, old, true);
  if (next.plane.vehicle.mode !== "air") throw new Error();
  const sample = next.plane.vehicle.sample;
  expect(next.limit).toBeNull();
  expect(sample.tick).toBe(1);
  expect(sample.indications.tick).toBe(1);
  expect(sample.air.positionM[1] - old.air.positionM[1]).toBeCloseTo(45 / 20, 8);
  expect(sample.systems.fuelL).toBeCloseTo(72 - 18 / 72_000, 8);
  expect(next).not.toHaveProperty("tower");
});

it("allows only an inbound flight to select the supported flap detents in flight", () => {
  function flaps(value: 0 | 10 | 20): CockpitCommand {
    return { kind: "control", frame: { source: "touch", actions: [{ kind: "set", control: "flapsDeg", value }] } };
  }
  for (const degrees of [0, 10, 20] as const) {
    expect(pilotControl(plane, flaps(degrees))).toBe(plane);
    const changed = pilotControl(plane, flaps(degrees), { inboundFlaps: true });
    expect(changed?.pending).toEqual({ flapsDeg: degrees });
  }
  expect(pilotControl(plane, flaps(15 as 10), { inboundFlaps: true })).toBeNull();
  const battery: CockpitCommand = {
    kind: "control", frame: { source: "touch", actions: [{ kind: "set", control: "battery", value: false }] },
  };
  expect(pilotControl(plane, battery, { inboundFlaps: true })).toBe(plane);
});

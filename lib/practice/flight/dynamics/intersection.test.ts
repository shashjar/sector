import { expect, it } from "vitest";
import { stepAir, type AirState, type FlightPhase } from ".";
import { calm, cruise, fly, forecast, from, neutral } from "./bench";

const lift: AirState = { ...cruise, positionM: [538.511, 0, 0], courseTrueDeg: 270, airspeedMps: 34.02, pitchDeg: 9 };
const flare: AirState = {
  ...cruise, positionM: [711.498, 0, 2.462709], courseTrueDeg: 270, airspeedMps: 32, pathDeg: -3, pitchDeg: 4.798631,
};
const inputs = { ...neutral, drive: 0.1, trim: 0.272006, pitch: 0.60, flapsDeg: 20 };

it("starts only from released mains, keeps a zero-height lift-off, and clips interrupted departure", () => {
  const full = { drive: 1, pitch: 1 };
  expect(stepAir(lift, neutral, calm)).toMatchObject({ kind: "unsupported", reason: "invalid release" });
  expect(stepAir({ ...lift, airspeedMps: 0 }, neutral, calm, "departure")).toMatchObject({
    kind: "unsupported", reason: "airspeed",
  });
  expect(stepAir({ ...lift, airspeedMps: 34 }, neutral, calm, "departure")).toMatchObject({
    kind: "unsupported", reason: "invalid release",
  });
  expect(stepAir({ ...lift, pitchDeg: 9.00001 }, neutral, calm, "departure")).toMatchObject({
    kind: "unsupported", reason: "invalid release",
  });
  expect(stepAir(lift, { ...neutral, flapsDeg: 0.25 }, calm, "departure")).toMatchObject({
    kind: "unsupported", reason: "invalid release",
  });
  expect(stepAir(lift, neutral, forecast(from(271, 3)), "departure")).toMatchObject({
    kind: "unsupported", reason: "wind alignment",
  });
  const first = fly(1, lift, full, calm, "departure");
  expect(first.positionM[2]).toBe(0);
  expect(first.groundMps[2]).toBeGreaterThan(0);
  expect(fly(5, lift, full, calm, "departure").positionM[2]).toBeCloseTo(0.003664653, 8);

  const second = fly(2, lift, { drive: 1 }, calm, "departure");
  expect(second.positionM[2]).toBeCloseTo(0.000004616, 8);
  expect(second.groundMps[2]).toBeLessThan(0);
  const hit = stepAir(second, { ...neutral, drive: 1 }, calm, "departure");
  if (hit.kind !== "intersection") throw new Error(hit.kind);
  expect(hit.airFraction).toBeCloseTo(0.011528327741, 10);
  expect(hit.sample.positionM[0]).toBeCloseTo(535.087544726, 8);
  expect(hit.sample.positionM[2]).toBe(0);
  expect(hit.blockedBy).toBe("recontact");
});

it("does not round away a small positive height at the nominal flare tick", () => {
  const after = (n: number) => fly(n, flare, inputs, calm, "approach");
  expect(after(30).slow).toBe(false);
  expect(after(31).slow).toBe(true);
  const s = after(40);
  expect(s.positionM[2]).toBeCloseTo(0.000000201, 9);
  const hit = stepAir(s, inputs, calm, "approach");
  if (hit.kind !== "intersection") throw new Error(hit.kind);
  expect(hit.airFraction).toBeCloseTo(0.000004432069, 10);
  expect(hit.remainingSec).toBeCloseTo(0.049999778397, 10);
  expect(hit.sample.positionM[0]).toBeCloseTo(649.999997346, 8);
  expect(hit.sample.positionM[2]).toBe(0);
  expect(hit.sample.pitchDeg).toBeCloseTo(8.836587263, 8);
  expect(hit.sample.airspeedMps).toBeCloseTo(29.365092299, 8);
  expect(hit.sample.groundMps[0]).toBeCloseTo(-29.351094445, 8);
  expect(hit.sample.groundMps[2]).toBeCloseTo(-0.906587330, 8);
  expect(hit.blockedBy).toBeNull();
});

it("keeps the current pose, power and descent trend when initiating a go-around", () => {
  const attempt = (n: number) => fly(n, { ...flare, positionM: [1800, 0, 60] }, { ...inputs, drive: 1, pitch: 0.4 });
  expect(attempt(1).positionM[2]).toBeCloseTo(59.91626247, 7);
  const after = attempt(40);
  expect(after.positionM[2]).toBeCloseTo(58.188679338, 8);
  expect(after.pathDeg).toBeCloseTo(0.120972825, 8);
  expect(after.groundMps[2] * 60 / 0.3048).toBeCloseTo(13.6, 1);
});

it("splits at the old vertical rate, measures the new sink and preserves horizontal headwind", () => {
  const headwind = forecast(from(270, 5));
  const s: AirState = { ...flare, positionM: [650, 0, 0.02], pitchDeg: 7, pathDeg: -1 };
  const c = { ...neutral, drive: 0.4, pitch: 1, flapsDeg: 20 };
  const hit = stepAir(s, c, headwind, "approach");
  if (hit.kind !== "intersection") throw new Error(hit.kind);
  expect(hit.airFraction).toBeCloseTo(0.716233606232, 10);
  expect(hit.remainingSec + hit.airFraction * 0.05).toBeCloseTo(0.05, 15);
  expect(hit.sample.positionM[0]).toBeCloseTo(649.033259169, 8);
  expect(hit.sample.groundMps[0]).toBeCloseTo(-26.966741538, 8);
  expect(hit.sample.groundMps[2]).toBeCloseTo(-0.553940806, 8);
  expect(hit.blockedBy).toBeNull();
});

it("records the intersection but blocks transfer if the vertical trend reverses inside the step", () => {
  const s: AirState = { ...flare, positionM: [650, 0, 0.0001], pitchDeg: 9, pathDeg: -0.005 };
  const hit = stepAir(s, inputs, calm, "approach");
  if (hit.kind !== "intersection") throw new Error(hit.kind);
  expect(hit.sample.groundMps[2]).toBeGreaterThan(0);
  expect(hit.blockedBy).toBe("contact sink");
});

it("retains exact end-of-step and start-of-step cases", () => {
  const z = 32 * Math.sin(Math.PI / 180) * 0.05;
  const s = { ...flare, pathDeg: -1, pitchDeg: 7 };
  expect(stepAir({ ...s, positionM: [650, 0, z] }, inputs, calm, "approach")).toMatchObject({
    kind: "intersection", airFraction: 1, remainingSec: 0,
  });
  expect(stepAir({ ...s, positionM: [650, 0, 0] }, inputs, calm, "approach")).toMatchObject({
    kind: "intersection", airFraction: 0, remainingSec: 0.05,
  });
});

it("tests both mains, alignment and all first-contact limits without accepting partial evidence", () => {
  const event = (changes: Partial<AirState>, weather = calm, phase: FlightPhase = "approach") =>
    stepAir({ ...flare, pathDeg: -1, positionM: [650, 0, 0], ...changes }, inputs, weather, phase);
  const check = (changes: Partial<AirState>, blockedBy: string | null) =>
    expect(event(changes)).toMatchObject({ kind: "intersection", blockedBy });
  check({ positionM: [-900, 13.9, 0] }, null);
  check({ positionM: [900, -13.9, 0] }, null);
  check({ positionM: [650, 13.900000000000002, 0] }, "off runway");
  check({ positionM: [900.00000001, 0, 0] }, "off runway");
  check({ courseTrueDeg: 270.00000001 }, "alignment");
  check({ bankDeg: 1e-10 }, "alignment");
  check({ yawOffsetDeg: -1e-10 }, "alignment");
  check({ airspeedMps: 36.00000001 }, "contact airspeed");
  check({ airspeedMps: 36 }, null);
  check({ pitchDeg: 10.00000001 }, "contact pitch");
  check({ pitchDeg: -0.1 }, "contact pitch");
  check({ pathDeg: -3 }, "contact sink");
  expect(event({}, forecast(from(90, 5)))).toMatchObject({ blockedBy: "wind alignment" });
  expect(event({}, forecast(from(270.00000001, 5)))).toMatchObject({ blockedBy: "wind alignment" });
  expect(event({}, calm, "flight")).toMatchObject({ blockedBy: "unexpected contact" });
});

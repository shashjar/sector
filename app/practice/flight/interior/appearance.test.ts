import { expect, it } from "vitest";
import { scan } from "@/lib/practice/flight/projection";
import type { PanelReading } from "@/lib/practice/flight/interior/panel";
import { sample } from "@/tests/flight-fixture/interior/bench";
import { samePicture, sameHardware } from "./appearance";
import { stackPositions, startStack } from "@/lib/practice/flight/indications/stack";
import { stackControls, type DialId, type KeyId } from "@/lib/practice/flight/indications";
import type { StackPaint } from "@/lib/practice/flight/stack";

const ramp = { ...sample("Ready"), look: scan };
const { controls, indications, pose } = ramp;
const change = (patch: Partial<PanelReading>) => ({ ...ramp, indications: { ...indications, ...patch } });

it("distinguishes time from a visible change on the ramp", () => {
  expect(samePicture(ramp, {
    ...ramp, tick: 108, controls: { ...controls }, pose: { ...pose, positionM: [...pose.positionM] },
    indications: { ...indications },
  })).toBe(true);
  for (const next of [
    { ...ramp, review: true }, { ...ramp, weather: sample("Ceiling").weather },
    { ...ramp, look: { ...scan, yawDeg: 1 } }, { ...ramp, magnification: 2 }, { ...ramp, focalPx: 925 },
    { ...ramp, controls: { ...controls, ptt: true } }, { ...ramp, controls: { ...controls, rudder: 0.01 } },
    { ...ramp, pose: { ...pose, pitchDeg: 0.1 } }, { ...ramp, pose: { ...pose, bankDeg: -0.2 } },
    { ...ramp, pose: { ...pose, headingTrueDeg: pose.headingTrueDeg + 1 } },
    { ...ramp, pose: { ...pose, positionM: [-599.999, -260, 0] as const } },
    change({ fuelL: null }), change({ volts: null }), change({ alternatorWarning: true }),
    change({ com: { ...indications.com, powered: false } }),
    change({ deviation: 0 }), change({ headingMagDeg: 87.01 }), change({ draft: ["DAM"] }),
    change({ xpdr: { ...indications.xpdr, pending: "6" } }),
  ]) expect(samePicture(ramp, next)).toBe(false);
});

it("accumulates fuel burn against the image on screen and always refreshes whole readings and zero", () => {
  let drawn = change({ fuelL: 70 });
  for (let tick = 1; tick <= 1200; tick++) {
    const next = change({ fuelL: 70 - 0.1 * tick / 1200 });
    if (!samePicture(drawn, next)) drawn = next;
    expect(Math.abs(drawn.indications.fuelL! - next.indications.fuelL!)).toBeLessThanOrEqual(0.005);
  }
  expect(samePicture(change({ fuelL: 49.501 }), change({ fuelL: 49.499 }))).toBe(false);
  expect(samePicture(change({ oilPsi: 0 }), change({ oilPsi: 0.001 }))).toBe(false);
  expect(samePicture(change({ rpm: 0.07 }), change({ rpm: 0 }))).toBe(false);
  expect(samePicture(ramp, change({ rpm: indications.rpm + 0.3 }))).toBe(false);
});

it("refreshes every movable part of the optional stack and withholds stale picks", () => {
  const positions = stackPositions(startStack(indications.com));
  const stack: StackPaint = { positions, pressed: null, selector: null, avionics: "ready" };
  const loaded = { ...ramp, stack };
  expect(samePicture(ramp, loaded)).toBe(false);
  expect(sameHardware(loaded, ramp)).toBe(false);
  expect(samePicture(loaded, { ...loaded, stack: { ...stack, positions: { ...positions } } })).toBe(true);
  for (const id of Object.keys(stackControls) as (KeyId | DialId)[]) {
    const control = stackControls[id];
    const next = control.kind === "key" ? { ...stack, pressed: id as KeyId }
      : { ...stack, positions: { ...positions, [id]: positions[id as DialId] + control.stepDeg } };
    expect(samePicture(loaded, { ...loaded, stack: next }), id).toBe(false);
    expect(sameHardware(loaded, { ...loaded, stack: next }), id).toBe(false);
  }
  const selector = { fix: "DAM", before: 0, leg: null, loadIssue: null, supported: false };
  const active = { ...loaded, stack: { ...stack, selector } };
  expect(samePicture(active, { ...active, stack: { ...stack, selector: { ...selector } } })).toBe(true);
  for (const change of [{ fix: "QUARRY" }, { before: 1 }, { before: null, leg: 0 }]) {
    const move = { ...active, stack: { ...stack, selector: { ...selector, ...change } } };
    expect(samePicture(active, move)).toBe(false);
    expect(sameHardware(active, move)).toBe(true);
  }
});

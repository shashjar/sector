import { freeze } from "./freeze";

// Sector Trainer A, docs/product/flight/trainer.md. Synthetic model constants,
// never aircraft procedures. Body vectors are [forward, right, up] meters.
export const trainer = freeze({
  id: "trainer-a", revision: 1,
  noseM: 2, tailM: 6.2, halfSpanM: 5.4,
  eye: [0, -0.28, 1.7], noseWheel: [1.6, 0, 0], mains: [[0, -1.1, 0], [0, 1.1, 0]],
  glareShield: [0.67, 0.55, 1.5], cowling: [1.6, 0.38, 1.34], // forward, half-width, height
  pillars: { forwardM: 0.46, rightM: [-0.6, 0.6], widthM: 0.04, bottomM: 1.23, topM: 1.98 },
  ready: {
    batteryAh: 8, fuelL: 79.89833, engineRpm: 750, busV: 28,
    throttle: 0, trim: 0, flapsDeg: 0, pitchDeg: 0, bankDeg: 0,
  },
  surface: {
    taxiMps: 4, coastMps2: 0.2, brakeMps2: 1.4, fullDriveMps2: 2,
    turnRadiusM: 20, lateralMps2: 0.8, maxMps: 42,
  },
  departure: {
    rotationMps: 30, sample: "step-start", rotationDegPerSec: 5, maxPitchDeg: 9,
    release: "step-end", heightM: 0, verticalMps: 0, descendingRecontact: "suspend",
  },
  contact: { airspeedMps: [28, 36], maxSinkMps: 1.2, pitchDeg: [0, 10], lowerDegPerSec: 4 },
  airborne: { airspeedMps: [28, 58], slowMps: 30, maxBankDeg: 30, maxWindMps: 10 },
});

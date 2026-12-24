// This import path is data only. No validator, controller, clock or browser dependencies.
import { field, type LinkId } from "./field";
import { freeze } from "./freeze";
import { trainer } from "./trainer";

export { field, trainer };
export type { Link, LinkId, Place, Point } from "./field";

export const services = freeze({
  ground: { station: "Alder Bend Ground", channelKHz: 121700 },
  tower: { station: "Alder Bend Tower", channelKHz: 119850 },
  atis: { station: "Alder Bend ATIS", channelKHz: 124600 },
});
export const weather = freeze({
  revision: 1, runway: "27", daylight: true, wind: { kind: "calm" },
  altimeterInHg: 29.92, visibilitySm: 10, sky: "clear",
});
export const start = freeze({
  aircraft: "own", callsign: "N734KT", configuration: "ready", place: "park",
  headingTrueDeg: 90, speedMps: 0, parkingBrake: true, transmitter: 1, service: "ground",
  tick: 0, paused: true, pilotHasControl: true, authority: null,
});
// A second stationary aircraft on the west side of the run-up pad, clear of Bravo.
export const traffic = freeze([
  { aircraft: "other", callsign: "N743KT", positionM: [864, -150, 0], headingTrueDeg: 0, speedMps: 0 },
]);

// Finite traces of physical links. No automatic transition at a stop or retry.
// Charlie includes the crossing already flown on G1. It cannot issue it again.
export const routes = freeze({
  normal: ["a1", "x18", "fork", "a2", "b1"],
  holdBefore18: ["a1"],
  afterHold: ["x18", "fork", "a2", "b1"],
  charlieStop: ["a1", "x18", "fork", "c1"],
  lineUp: ["line27"],
  delta: ["roll", "d27", "dF", "fDE", "fHome"],
  echo: ["roll", "missDelta", "e27", "eF", "fHome"],
} as const satisfies Record<string, readonly LinkId[]>);

// Authoring references only. A separate controller must issue and deliver each revision.
export const instructions = freeze([
  { revision: "G1", route: "normal", replaces: null, hold: "b27", crossing: "x18", trigger: null },
  { revision: "G2", route: "holdBefore18", replaces: "G1", hold: "a18w", crossing: null, trigger: { link: "a1", xM: -180 } },
  { revision: "G3", route: "afterHold", replaces: "G2", hold: "b27", crossing: "x18", trigger: null },
  { revision: "charlieStop", route: "charlieStop", replaces: "G1", hold: "c27", crossing: null, trigger: { link: "fork", xM: 100 } },
]);

export const localLesson = freeze({
  scenario: field.id, revision: field.revision, content: "west", contentRevision: 1, seed: 7,
  trainer: trainer.id, trainerRevision: trainer.revision,
  units: { position: "ENU-m", heading: "degT", altitude: "ft-MSL", speed: "m/s", channel: "kHz" },
  services, weather, start, traffic, departure: "27", landing: "27",
  evidence: ["A1", "U1", "SEC-034", "SEC-035"],
  routes, ground: { aircraft: "own", service: "ground", instructions },
  // Checkpoint IDs mark opportunities for a complete session checkpoint, never a respawn.
  checkpoints: {
    ramp: "park", before18: "west", after18: "clear", runup: "runup", charlie: "c", bravo: "b",
    delta: "dClear", echo: "eClear", parked: "park",
  },
  flight: ["line27", "bridge", "dam", "quarry", "midpoint", "abeam", "final", "rollout"],
});

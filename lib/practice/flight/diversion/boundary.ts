import { closeMovement } from "../clearances";
import type { World as Flight } from "../homePhase";
import { stop } from "../homePhase/state";
import type { Weather } from "../weather";

export type Issue = Readonly<{ tick: number; lastOldId: number }>;

export function station(f: Flight) {
  return (f.home ?? f.previous.inbound ?? f.previous.previous.outbound)?.radio.ground;
}

// Apply once, before that interval's broadcast and before checking any
// arriving pilot report. Words already in flight keep their old identity.
export function revise(f: Flight, update: Weather, changed: Issue): Flight {
  const { home, previous } = f;
  const { inbound } = previous;
  const ground = { ...station(f)!, weather: update.report };
  if (home) return {
    ...f, home: { ...home, aircraft: { ...home.aircraft, weather: update }, radio: { ...home.radio, ground, changed } },
  };
  if (inbound) {
    const flight = { ...inbound.pattern.flight, weather: update };
    return {
      ...f, previous: { ...previous, inbound: {
        ...inbound, pattern: { ...inbound.pattern, flight },
        plane: { ...inbound.plane, vehicle: { mode: "air", sample: flight } },
        radio: { ...inbound.radio, ground, changed },
      } },
    };
  }
  const outbound = previous.previous.outbound!;
  const { vehicle } = outbound.plane;
  if (vehicle.mode !== "air") throw new Error("Missing airborne handoff");
  const plane = { ...outbound.plane, vehicle: { ...vehicle, sample: { ...vehicle.sample, weather: update } } };
  const radio = { ...outbound.radio, ground };
  return {
    ...f, previous: { ...previous, previous: { ...previous.previous, outbound: { ...outbound, plane, radio } } },
  };
}

// Stop at the last supported observation BEFORE the first interval with
// the closure. Do not call advance, transmit a fictitious cancellation,
// declare a go-around or extrapolate the aircraft another 50 ms.
const held = "Rehearsal held for discussion. No further movement is modeled.";
export function hold(f: Flight, tick: number): Flight {
  const { home, previous } = f;
  if (home) return { ...f, home: stop(home, "unsupported", held) };
  const { inbound } = previous;
  if (inbound) {
    const { radio } = inbound;
    const tower = { ...radio.tower, ended: true, ledger: closeMovement(radio.tower.ledger) };
    return {
      ...f, previous: { ...previous, inbound: {
        ...inbound, guide: "off", limitation: held, radio: { ...radio, tower },
        pattern: { ...inbound.pattern, permission: "closed" },
        permissions: [...inbound.permissions, { tick, circuit: tower.previous.length + 1, state: "unresolved" }],
      } },
    };
  }
  const outbound = previous.previous.outbound!;
  return {
    ...f, previous: { ...previous, previous: { ...previous.previous, outbound: { ...outbound, limitation: held } } },
  };
}

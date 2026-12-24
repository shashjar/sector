import type { Airtime, Transmission } from "../airtime";
import type { Arrival, ArrivalTransmission } from "../arrivalRadio";
import type { ClearanceLedger } from "../clearances";
import type { ComState } from "../com";
import { taxiOrder, type ControllerOrder, type VoiceFrame } from "../controllerSpeech";
import type { World } from "../homePhase";

type Radio = {
  air: Airtime<Transmission & { arrival?: ArrivalTransmission }>;
  busy: readonly number[];
  origin?: number;
};

// Only identity and current order travel to the gate. Nothing pending,
// from the learner, or from a clipped caption belongs to a device.
function movement(ledger: ClearanceLedger): ControllerOrder {
  const revision = ledger.find(x => !x.retiredBy && x.instruction.scope === "movement")?.instruction.revision;
  switch (revision) {
    case "G1": case "G2": case "G3": case "charlieStop":
    case "towerHold": case "towerLineUp": case "takeoff": case "towerTakeoff":
    case "cancelLineUp": case "cancelTakeoff": case "cancelTowerTakeoff": return revision;
    default: return null;
  }
}

function approaching({ instruction, ended }: Arrival): ControllerOrder {
  if (!instruction || ended) return null;
  const { script, id } = instruction;
  switch (script) {
    case "continue": case "land": case "goAround": case "handoff": return { script, id };
    default: return null;
  }
}

function observe({ air, busy, origin }: Radio, com: ComState, order: ControllerOrder, station: string) {
  const proof = air.controller;
  const tx = proof?.delivery.transmission;
  const identified = !tx?.arrival || !!origin && origin + tx.arrival.id === tx.id;
  const heard = proof && identified && air.history.includes(proof.request.caption) ? proof : null;
  return { tick: air.tick, com, order, station, busy, heard };
}

export function observeVoice({ previous, home }: World) {
  if (home) {
    const { radio, aircraft, phase, exit } = home;
    const { tower, route, air } = radio;
    const stop = phase === "foxtrot" ? "F" : phase === "stopped" ? exit : null;
    const latest = route.journal.at(-1);
    const order = latest
      ? !home.end && !tower.ended && tower.stopped && !aircraft.surface.speedMps && stop
        && !route.pending && route.readback === null && latest.status === "received"
        ? taxiOrder(air.lastId.ground, latest.text, stop) : null
      : approaching(tower);
    return observe(radio, aircraft.indications.stack.com, order, "home");
  }
  const { inbound, previous: { outbound, ramp } } = previous;
  if (inbound) {
    const indications = inbound.wheels?.indications ?? inbound.plane.vehicle.sample.indications;
    return observe(inbound.radio, indications.stack.com, approaching(inbound.radio.tower),
      inbound.radio.tower.goAround ? "go-around" : "inbound");
  }
  if (outbound) {
    const { radio, plane } = outbound;
    return observe(radio, plane.vehicle.sample.indications.stack.com,
      radio.tower.ended ? null : movement(radio.tower.ledger), "departure");
  }
  return observe(ramp.station, ramp.instruments.stack.com, movement(ramp.station.ground.ledger), "ramp");
}

export type Observation = ReturnType<typeof observeVoice>;

// The observer boundary structured-clones each sample separately. Bind
// playback to this interval's origin and preserve caption object identity
// within the clone. Arrival wraps a local transmission in an airtime ID.
export function voiceFrame({ tick, heard, busy }: Observation, origin: object): VoiceFrame {
  const frame: VoiceFrame = {
    air: { tick, origin, pending: [], lastId: {}, history: [], truncated: 0 },
    captions: [], deliveries: [], requests: [], busy: [...busy],
  };
  if (!heard) return frame;
  const { delivery, request } = heard;
  const { transmission: tx } = delivery;
  const original = tx.arrival;
  if (original && (original.source !== tx.source || original.tick !== tx.tick
    || original.channelKHz !== tx.channelKHz || original.text !== tx.text)) return frame;
  const captions = [request.caption];
  return {
    ...frame, air: { ...frame.air, history: captions }, captions, requests: [request],
    deliveries: [{ ...delivery, transmission: original ?? tx }],
  };
}

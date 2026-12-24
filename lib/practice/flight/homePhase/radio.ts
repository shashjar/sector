// The Tower handoff and the Ground request are separate air-time exchanges.
// A request, correct brief or previously flown route grants no movement.
import { scheduleAirtime, type Receipt, type Transmission } from "../airtime";
import { changeArrival, type ArrivalTransmission } from "../arrivalRadio";
import { parseCall } from "../calls";
import {
  acknowledge, checkAction, clearances, closeMovement, consume, deliver, foxtrotStop, issue, type ClearanceLedger,
} from "../clearances";
import type { ComState } from "../com";
import { services } from "../fixtures/localLesson";
import { prepareRadio, receive, reviewCalls, type Radio as Prior } from "../inboundPhase/radio";
import type { Traffic } from "../inboundPhase/traffic";
import { heard } from "../outboundPhase/radio";
import { at, type Exit } from "../parking/motion";
import { addressed, identity, readback } from "./words";
import type { SurfaceState, surfaceAt } from "../surface";
import type { RadioRecord } from "./types";

const prompts = {
  hold: "hold position, traffic ahead.",
  verify: "verify taxi route and destination.",
  position: "verify position.",
  remaining: "taxi to West ramp via Foxtrot.",
  confirm: "verify remaining route and destination.",
  request: "say position and request.",
};
type Reply = Transmission & { script: "route" | keyof typeof prompts };
type Route = Readonly<{
  ledger: ClearanceLedger;
  pending: Reply | null;
  journal: readonly RadioRecord[];
  issued: number | null;
  heard: number | null;
  readback: number | null;
  held: number | null;
  disputedPosition: boolean;
}>;
export type Radio = Prior & { route: Route };
const { channelKHz } = services.ground;
const instruction = (way: Exit) => way === "D" ? clearances.inDelta : clearances.inEcho;
const names = { D: "Delta", E: "Echo" };

export function handoff(r: Prior): Radio {
  return {
    ...r, turn: { sequence: r.turn.sequence + 1 }, notice: null,
    route: {
      ledger: r.tower.ledger.filter(row => row.instruction.scope === "restriction"),
      pending: null, journal: [], issued: null, heard: null, readback: null, held: null, disputedPosition: false,
    },
  };
}

export function close(r: Radio): Radio {
  return { ...r, route: { ...r.route, ledger: closeMovement(r.route.ledger) } };
}

export function permitted(r: Radio, way: Exit, index: number) {
  const g = instruction(way);
  const { heard, readback, pending } = r.route;
  return heard !== null && readback !== null && readback > heard && !pending && !r.tower.ended
    && checkAction(r.route.ledger, g, g.actions[index]) === "available";
}

export function used(r: Radio, way: Exit, index: number): Radio {
  const g = instruction(way);
  return { ...r, route: { ...r.route, ledger: consume(r.route.ledger, g, g.actions[index]) } };
}

function reply(r: Radio, way: Exit, script: Reply["script"], tick: number, com: ComState): Radio {
  const order = script === "route" || script === "remaining";
  const content = script === "route" ? "taxi to West ramp via " + names[way] + ", Foxtrot."
    : prompts[script];
  const tx: Reply = {
    source: "ground", id: (r.air.lastId.ground ?? 0) + 1, channelKHz, tick, script,
    text: "Skyhawk 734KT, " + content,
  };
  const row: RadioRecord = {
    tick, finished: null, speaker: "Ground", channelKHz, addressedTo: "own", status: "pending",
    text: null, revision: order ? instruction(way).revision : null,
  };
  const route = {
    ...r.route, readback: null, pending: tx, journal: [...r.route.journal, row],
    heard: order ? null : r.route.heard,
    disputedPosition: script === "position" || (!order && r.route.disputedPosition),
  };
  return { ...r, route, air: scheduleAirtime(r.air, tx, com) };
}

function report(r: Radio, first: boolean, tx: ArrivalTransmission, status: Receipt["status"],
  tick: number, com: ComState, surface: SurfaceState, traffic: Traffic, way: Exit | null): Radio {
  const { route, tower } = r;
  if (!way || tower.ended || !tower.stopped || !tx.atKey?.stopped || surface.speedMps
    || route.pending || tx.channelKHz !== channelKHz) return r;

  // The arrival controller ends the exit handoff once we move. The
  // clearance ledger still owns the last movement from Foxtrot.
  const g = instruction(way);
  const last = at(surface, foxtrotStop, 270) && checkAction(route.ledger, g, g.actions[2]) === "available";
  if (!last && (tx.atKey.exit !== way || tower.exit !== way
    || (tower.phase !== "ground" && tower.phase !== "requested"))) return r;
  // A disputed route on Foxtrot cannot reuse a receipt from the exit.
  // Keep a fresh, unanswered repeat available for a corrected readback.
  const dispute = () => ({
    ...r, route: { ...route, readback: null, heard: last && route.readback !== null ? null : route.heard },
  });
  if (status !== "received") return dispute();
  const call = parseCall(tx.text);
  const speaker = identity(call);
  if (speaker === "other") return r;
  if (speaker === "unknown") return dispute();
  const match = readback(call, last ? "F" : way);
  if (last) {
    if (match === "repeat" || match === "match" && route.heard === null) {
      return reply(r, way, "remaining", tick, com);
    }
    if (match !== "match" || route.heard === null || tx.tick <= route.heard) {
      return reply(dispute(), way, "confirm", tick, com);
    }
    return route.readback !== null ? r : { ...r, route: { ...route, readback: tick } };
  }

  // An exit dispute survives even a perfect guess at the old route.
  // Require a fresh position-bound request before repeating it.
  const claim = tower.journal[tx.id - 1]?.report;
  const location = claim?.intent === "taxi" || claim?.intent === "clear" ? claim.exit : null;
  if (tower.phase === "ground") {
    if (!addressed(call)) return r;
    return reply(r, way, location && location !== way ? "position" : "request", tick, com);
  }
  const request = claim?.intent === "taxi" && location === way;
  if (location && location !== way || route.disputedPosition && !request) {
    return reply(r, way, "position", tick, com);
  }
  // The preceding airplane stays on its chosen exit. There is enough
  // space for this stop, but never an onward route through it.
  if (way === traffic.exit) return reply(r, way, "hold", tick, com);
  if (first) {
    const ledger = issue(route.ledger, g, surface);
    if (ledger === route.ledger) return r;
    return reply({ ...r, route: { ...route, ledger, issued: tick } }, way, "route", tick, com);
  }
  if (route.issued === null) return r;
  if (request || match === "repeat" || match === "match" && route.heard === null) {
    return reply(r, way, "route", tick, com);
  }
  if (match !== "match" || route.heard === null || tx.tick <= route.heard) return reply(r, way, "verify", tick, com);
  return { ...r, route: { ...route, ledger: acknowledge(route.ledger, g), readback: tick } };
}

function delivered(r: Radio, tx: Reply, receipt: Receipt, tick: number): Radio {
  const { route, tower } = r;
  const journal = [...route.journal];
  const last = journal.length - 1;
  journal[last] = {
    ...journal[last], status: receipt.status, finished: tick,
    text: heard(r.captions, tick, tx.channelKHz, receipt.status),
  };
  const row = route.ledger.find(entry => entry.instruction.scope === "movement" && !entry.retiredBy);
  const order = (tx.script === "remaining" || tx.script === "route" && tower.exit) && row;
  const complete = receipt.status === "received";
  return {
    ...r, turn: receipt.status === "missed" ? r.turn : { sequence: r.turn.sequence + 1 },
    route: {
      ...route, pending: null, journal,
      ledger: order ? deliver(route.ledger, order.instruction, receipt.status, order.transmission + 1) : route.ledger,
      heard: order && complete ? tick : route.heard,
      held: tx.script === "hold" && complete ? tick : route.held,
    },
  };
}

/** Key-down uses the preceding measured position. Receipt sees this
 * interval's actual footprint. A clear report spanning the stop is early. */
export function advanceRadio(r: Radio, tick: number, com: ComState, traffic: Traffic,
  sample: ReturnType<typeof surfaceAt> | null, exit: Exit | null): Radio {
  const prepared = prepareRadio(r, {
    tick, com, traffic, fix: { point: "unknown" }, visible: false, update: null,
    amend: false, continueApproach: false, withdraw: false,
  });
  const tower = sample ? changeArrival(prepared.tower, { kind: "surface", sample }, tick) : prepared.tower;
  const { radio, deliveries } = receive({ ...prepared, tower }, tick, com);
  let next: Radio = { ...radio, route: r.route };
  if (r.tower.stopped !== tower.stopped) next = { ...next, turn: { sequence: next.turn.sequence + 1 } };
  for (const { transmission: tx, receipt } of deliveries) {
    if (tx === next.route.pending) next = delivered(next, next.route.pending, receipt, tick);
    if (tx.source === "pilot" && tx.arrival && sample && !r.route.pending) {
      next = report(next, tower.phase !== "requested", tx.arrival, receipt.status, tick, com, sample.state, traffic, exit);
    }
  }
  return next;
}

export function calls(r: Radio, beganAt: number) {
  return [...reviewCalls(r).filter(c => c.tick > beganAt), ...r.route.journal].sort((a, b) => a.tick - b.tick);
}

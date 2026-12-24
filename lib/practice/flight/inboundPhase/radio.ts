// Keep controller intent, what crossed the simulated channel and what the
// learner copied separate. Pending radio objects belong to the branch.
import { discardAirtime, scheduleAirtime, stepAirtime, type Airtime, type Transmission } from "../airtime";
import {
  arrivalAuthority, changeArrival, startArrival, type Arrival, type ArrivalEvent, type ArrivalTransmission,
} from "../arrivalRadio";
import { MAX_CALL_LENGTH } from "../calls";
import { routeCom, type ComState } from "../com";
import { services, start } from "../fixtures/localLesson";
import { changeGround, copyFields, observeGround } from "../ground";
import type { OutboundSeat, TowerRecord } from "../outboundPhase";
import { heard, observeRadio, type Radio as Prior } from "../outboundPhase/radio";
import { briefLimit, noteVersions } from "../parkedLesson";
import type { Weather } from "../weather";
import { trafficCall, type Traffic } from "./traffic";
import type { ArrivalReview, InboundCommand, TrafficReport } from "./types";

type Carrier = Transmission & { arrival?: ArrivalTransmission };
type Request = Extract<InboundCommand, { kind: "call" | "copy" | "note" }>;
type Queued = { text: string; com: ComState; channelKHz: number };
type Fix = Extract<ArrivalEvent, { kind: "position" }>["fix"];
export type Radio = Pick<Prior, "ground" | "captions" | "notes" | "busy" | "notice"> & Readonly<{
  origin: number;
  air: Airtime<Carrier>;
  tower: Arrival;
  turn: Arrival["turn"];
  submitted: OutboundSeat["ground"]["journal"];
  queued: Queued | null;
  entryCall: number | null;
  lostAt: number | null;
  reports: readonly TrafficReport[];
  others: readonly TowerRecord[];
  changed: { tick: number; lastOldId: number } | null;
}>;

export function returnRadio(prior: Prior): Radio {
  const { air, ground, captions, notes, busy } = prior;
  const ledger = prior.tower.ledger.filter(row => row.instruction.scope === "restriction");
  const submitted = observeRadio(prior).ground.journal.filter(line => line.source === "pilot" && line.id > prior.origin);
  return {
    air, ground, captions, notes, busy, submitted, notice: null, others: [],
    origin: Math.max(air.tick + 1, air.lastId.pilot ?? 0, air.lastId.tower ?? 0),
    tower: { ...startArrival("return"), ledger, tick: air.tick }, turn: { sequence: prior.tower.turn.sequence + 1 },
    queued: null, changed: null, entryCall: null, lostAt: null, reports: [],
  };
}

// Store the pilot's actual route at key-down. Apply the request after
// this sample's visibility measurement, even when submitted in that order.
export function request(s: Radio, c: Request, tick: number, com: ComState): Radio {
  if (c.kind === "note") {
    return c.after === s.notes.length && c.after < noteVersions && typeof c.text === "string"
      && c.text.trim() && c.text.length <= briefLimit ? { ...s, notes: [...s.notes, { tick, text: c.text }] } : s;
  }
  if (s.tower.ended || c.turn !== s.turn) return s;
  const turn = { sequence: s.turn.sequence + 1 };
  if (c.kind === "copy") {
    const ground = changeGround(s.ground, { ...c, turn: s.ground.turn }, tick);
    return ground === s.ground ? s : { ...s, ground, turn };
  }
  if (s.queued || s.tower.pending.pilot || typeof c.text !== "string" || !c.text.trim() || c.text.length > MAX_CALL_LENGTH) return s;
  const channelKHz = routeCom(com).transmit?.channelKHz;
  if (!channelKHz) return { ...s, notice: "Last call not sent. The radio had no power." };
  return { ...s, queued: { text: c.text, com, channelKHz }, turn, notice: null };
}

export function information(r: Radio): ArrivalReview["information"] {
  const { journal, copies } = r.ground;
  const atis = journal.filter(row => row.source === "atis" && !row.partial);
  const first = r.changed?.lastOldId ?? 0;
  const current = new Set(atis.filter(row => row.id > first).map(row => row.id));
  const copy = copies.find(row => row.reportId !== null && current.has(row.reportId)
    && copyFields.some(key => row.notes[key].trim()));
  const contact = r.tower.journal.find(row => row.report?.intent === "inbound"
    && row.transmission.channelKHz === services.tower.channelKHz);
  const entry = r.entryCall === null ? null : r.tower.journal[r.entryCall - 1];
  return {
    firstHeard: atis[0]?.tick ?? null, firstCopy: copies[0]?.tick ?? null, changed: r.changed?.tick ?? null,
    currentHeard: atis.find(row => current.has(row.id))?.tick ?? null, currentCopy: copy?.tick ?? null,
    contact: contact?.transmission.tick ?? null,
    acknowledged: entry?.report?.code === r.ground.weather.code && entry.transmission.tick > (r.changed?.tick ?? 0)
      ? entry.report.code : null,
  };
}

function connect(air: Radio["air"], tower: Arrival, com: ComState, origin: number, key?: ComState) {
  for (const { transmission: tx } of air.pending) {
    if (tx.arrival && tx.arrival !== tower.pending[tx.arrival.source]) air = discardAirtime(air, tx);
  }
  for (const tx of Object.values(tower.pending)) {
    if (!tx || (air.lastId[tx.source] ?? -1) >= origin + tx.id) continue;
    const route = tx.source === "pilot" && key ? key : com;
    air = scheduleAirtime(air, {
      source: tx.source, tick: tx.tick, channelKHz: tx.channelKHz, text: tx.text, arrival: tx, id: origin + tx.id,
    }, route);
  }
  return air;
}

type Context = Readonly<{
  tick: number; com: ComState; fix: Fix; visible: boolean; traffic: Traffic; update: Weather | null;
  amend: boolean; continueApproach: boolean; withdraw: boolean;
}>;

// Apply observations before the pilot and receivers. Never backdate a
// completed transmission to the beginning of its last occupied interval.
export function prepareRadio(r: Radio, c: Context): Radio {
  const { tick, com, traffic, fix, update } = c;
  let { air, ground, others, changed } = r;
  let tower = changeArrival(r.tower, { kind: "traffic", traffic: traffic.status }, tick);
  const event = (input: ArrivalEvent) => { tower = changeArrival(tower, input, tick); };
  if (tower.position.point !== fix.point) event({ kind: "position", fix });
  event({ kind: "sighting", aircraft: tower.leader, acquired: c.visible });
  const first = tower.pending.pilot?.atKey?.sighting?.first;
  const lostAt = r.lostAt ?? (first && first !== tower.sighting?.first ? tick : null);
  const current = tower.instruction;
  if (current && c.withdraw) event({ kind: "towerGoAround", current });
  if (current && !tower.pending.tower && !tower.pending.pilot) {
    if (c.amend) event({ kind: "amend", current });
    if (c.continueApproach) event({ kind: "continueApproach", current });
    if (fix.point === "final" && tower.traffic === "occupied") event({ kind: "occupiedFinal", current });
    if (tower.sequence && tower.traffic === "clear") event({ kind: "releaseSequence", current });
  }

  const { queued } = r;
  if (queued) event({
    kind: "call", text: queued.text, turn: tower.turn, channelKHz: queued.channelKHz, heardCode: ground.heard?.report.code,
  });
  if (update) {
    // Update the shared broadcast, without a spurious Ground prompt
    // or replacing an in-progress loop of the prior issue.
    changed = { tick, lastOldId: ground.serial };
    ground = { ...ground, weather: update.report };
  }
  if (tick % 240 === 1) ground = changeGround(ground, { kind: "broadcast" }, tick);
  if (ground.pending.atis) air = scheduleAirtime(air, ground.pending.atis, com);
  const message = trafficCall(traffic);
  if (message) {
    const channelKHz = services.tower.channelKHz;
    air = scheduleAirtime(air, { source: "other", id: tick, tick, channelKHz, text: message }, com);
    others = [...others, {
      tick, channelKHz, speaker: "Traffic", addressedTo: null, revision: null,
      text: null, finished: null, status: "pending",
    }];
  }
  return {
    ...r, ground, others, changed, tower, lostAt, queued: null, air: connect(air, tower, com, r.origin, queued?.com),
  };
}

export type Coverage = (tx: Transmission) => boolean;
export function finishRadio(r: Radio, tick: number, com: ComState, coverage?: Coverage) {
  return receive(r, tick, com, coverage).radio;
}

// A later Ground controller shares this receiver. One advance, even when
// a broadcast, a pilot transmission and the new reply overlap.
export function receive(r: Radio, tick: number, com: ComState, coverage?: Coverage) {
  let { ground, turn, others, notice, tower, entryCall, lostAt, reports } = r;
  const output = stepAirtime(connect(r.air, tower, com, r.origin), tick, com, coverage);
  for (const { transmission: tx, receipt } of output.deliveries) {
    if (tx.arrival) {
      const before = tower;
      tower = changeArrival(tower, { kind: "delivery", transmission: tx.arrival, receipt, currentCode: ground.weather.code }, tick);
      if (tx.source === "tower" && receipt.status !== "missed") turn = { sequence: turn.sequence + 1 };
      if (tx.source === "pilot") {
        const claim = tower.journal[tx.arrival.id - 1]?.report?.intent;
        // Parsed words alone cannot establish a Tower exchange. Retain
        // wrong-channel and stale calls in the transcript for comparison.
        if (before.phase === "inbound" && tower.phase === "entry") entryCall = tx.arrival.id;
        if (before.sequence !== tower.sequence && (claim === "seen" || claim === "unseen")) {
          const supported = claim === "seen" && tower.sequence?.supported === true;
          reports = [...reports, {
            tick: tx.tick, finished: tick, claim, circuit: tx.arrival.circuit, supported, lostAt,
            visibleFrom: tx.arrival.atKey?.sighting?.first.tick ?? null,
          }];
        }
        lostAt = null;
        if (receipt.status !== "received") notice = "Call interrupted. Wait and try again.";
      }
    } else if (tx.source === "atis" && tx === ground.pending.atis) {
      ground = changeGround(ground, { kind: "delivery", transmission: ground.pending.atis, receipt }, tick);
    } else if (tx.source === "other") {
      const text = heard(output.captions, tick, tx.channelKHz, receipt.status);
      others = others.map(row => row.tick === tx.tick ? { ...row, text, finished: tick, status: receipt.status } : row);
    }
  }
  // An occupied or unresolved sequence is never a landing grant. Always
  // wait for the explicit release and its receipt in this exercise.
  if (tower.instruction && tower.phase === "continue" && !tower.sequence && tower.traffic === "clear") {
    tower = changeArrival(tower, {
      kind: "land", current: tower.instruction, aircraft: start.callsign, runway: "27",
    }, tick);
  }
  const radio: Radio = {
    ...r, tower, ground, others, turn, notice, entryCall, lostAt, reports, busy: output.busy,
    air: connect(output.air, tower, com, r.origin),
    captions: output.captions.length ? [...r.captions, ...output.captions] : r.captions,
  };
  return { radio, deliveries: output.deliveries };
}

export function authorized(r: Radio) {
  return !r.queued && !r.tower.pending.pilot && !r.tower.pending.tower && arrivalAuthority(r.tower);
}

export function receiver({ ground, tower, turn, notice, origin, submitted, notes, captions, busy, air }: Radio) {
  const { copies, journal, reportId } = observeGround(ground);
  const calls = tower.journal.flatMap(({ transmission: tx }) => tx.source === "pilot"
    ? [{ id: origin + tx.id, source: tx.source, text: tx.text, tick: tx.tick, channelKHz: tx.channelKHz }] : []);
  const editor: OutboundSeat["ground"] = {
    journal: [...journal, ...submitted, ...calls].sort((a, b) => a.tick - b.tick), turn, copies, reportId, notice,
    position: "between", busy: !!tower.pending.pilot, ended: tower.ended,
  };
  return {
    ground: editor, notes, captions, busy, playback: { history: air.history },
    interrupted: air.pending.some(p => p.transmission.source === "pilot" && p.unkeyed),
  };
}

export function reviewCalls(r: Radio) {
  const rows = r.tower.journal.map<TowerRecord>(({ transmission: tx, receipt, finished }) => {
    const status = receipt?.status ?? "pending";
    const text = tx.source === "pilot" ? tx.text : heard(r.captions, finished, tx.channelKHz, status);
    const known = tx.source === "tower" && (!r.tower.departure || status === "received");
    return {
      tick: tx.tick, channelKHz: tx.channelKHz, speaker: tx.source === "pilot" ? "You" : "Tower",
      revision: known && tx.issued ? "Arrival " + tx.issued : null, text, finished: finished ?? null, status,
      addressedTo: known ? "own" : null,
    };
  });
  return [...rows, ...r.others].sort((a, b) => a.tick - b.tick);
}

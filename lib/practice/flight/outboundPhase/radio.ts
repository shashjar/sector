import { discardAirtime, scheduleAirtime, stepAirtime, type Airtime, type Caption, type Transmission } from "../airtime";
import { routeCom, type ComState } from "../com";
import { changeDeparture, departureAuthority, startDeparture, type Departure, type DepartureTransmission } from "../departureRadio";
import { services } from "../fixtures/localLesson";
import { changeGround, observeGround, type GroundCommand, type GroundWorld } from "../ground";
import { briefLimit, noteVersions, type GroundStation, type StationCommand } from "../parkedLesson";
import { calls } from "./traffic";
import type { OutboundSeat, TowerRecord } from "./types";

type Signal = Transmission & { original?: DepartureTransmission; speaker?: TowerRecord["speaker"] };
export type Radio = Pick<GroundStation, "captions" | "notes" | "busy"> & Readonly<{
  origin: number;
  air: Airtime<Signal>;
  ground: GroundWorld;
  tower: Departure;
  notice: string | null;
  others: readonly TowerRecord[];
}>;

export function handoff(station: GroundStation, route?: "pattern" | "home"): Radio {
  const { captions, notes, air, busy, ground } = station;
  // Separate stations own separate movement ledgers. Keep the Ground hold
  // at the end of its original trace. Independent restrictions still apply.
  const ledger = ground.ledger.filter(r => r.instruction.scope === "restriction");
  const tower: Departure = {
    ...startDeparture(route ? "unknown" : "occupied"), tick: air.tick, ledger,
    ...(route && { itinerary: { route, requestedAt: null }, turn: { sequence: ground.turn.sequence + 1 } }),
  };
  const origin = Math.max(air.tick + 1, air.lastId.pilot ?? 0, air.lastId.tower ?? 0);
  return { origin, air, busy, captions, ground, notes, tower, notice: null, others: [] };
}

export function submitRadio(s: Radio, command: GroundCommand | Extract<StationCommand, { kind: "note" }>,
  tick: number, com: ComState): Radio {
  const { tower, ground, notes } = s;
  if (command.kind === "note") {
    const { after, text } = command;
    return after === notes.length && after < noteVersions && typeof text === "string" && text.trim() && text.length <= briefLimit
      ? { ...s, notes: [...notes, { tick, text }] } : s;
  }
  if (tower.turn !== command.turn || tower.ended) return s;
  if (command.kind === "copy") {
    const next = changeGround(ground, { ...command, turn: ground.turn }, tick);
    return next === ground ? s : {
      ...s, ground: next, tower: { ...tower, turn: { sequence: tower.turn.sequence + 1 } },
    };
  }
  const channelKHz = routeCom(com).transmit?.channelKHz;
  if (!channelKHz) return { ...s, notice: "Last call not sent. The radio had no power." };
  const next = changeDeparture(tower, { kind: "call", text: command.text, turn: command.turn, channelKHz }, tick);
  return next === tower ? s : { ...s, tower: next, notice: null };
}

// Keep the ACTUAL controller object for replies after retuning or forking.
// Ground and Tower both number their pilot calls from one. The new phase's
// origin follows every transmission in the short, bounded Ground ledger.
function connect(air: Airtime<Signal>, s: Radio, com: ComState) {
  for (const { transmission: tx } of air.pending) {
    if (tx.original && tx.original !== s.tower.pending[tx.original.source]) air = discardAirtime(air, tx);
  }
  for (const tx of Object.values(s.tower.pending)) {
    if (tx && (air.lastId[tx.source] ?? -1) < s.origin + tx.id) {
      air = scheduleAirtime(air, { ...tx, original: tx, id: s.origin + tx.id }, com);
    }
  }
  const atis = s.ground.pending.atis;
  return atis ? scheduleAirtime(air, atis, com) : air;
}

// Co-terminal carriers can leave one partial caption and one fully
// blocked receipt. Never credit the audible fragment to both speakers.
export function heard(captions: readonly Caption[], tick: number | undefined, channelKHz: number, status: TowerRecord["status"]) {
  if (status !== "partial" && status !== "received") return null;
  return captions.find(c => c.tick === tick && c.channelKHz === channelKHz)?.text || null;
}

export function advanceRadio(s: Radio, tick: number, com: ComState, traffic: Departure["traffic"],
  cancel: boolean, rollAt: number | null, canEnter: boolean) {
  let { air, ground, notice, others } = s;
  let tower = changeDeparture(s.tower, { kind: "traffic", traffic }, tick);
  const incoming = calls.find(call => tick - s.origin === call.after) ??
    (rollAt !== null && tick === rollAt + 60
      ? { speaker: "Tower" as const, text: "Skyhawk 743KT, Alder Bend Tower, stand by." } : null);
  if (incoming && !s.tower.itinerary) {
    const channelKHz = services.tower.channelKHz;
    const { speaker, text } = incoming;
    air = scheduleAirtime(air, { source: "other", tick, id: tick, channelKHz, speaker, text }, com);
    others = [...others, {
      speaker, tick, channelKHz, finished: null, text: null, status: "pending", revision: null,
      addressedTo: speaker === "Tower" ? "other" : null,
    }];
  }
  // The same ATIS continues in phase with the ramp, including any word
  // already in progress. Copies bind to the actual report that was heard.
  if (tick % 240 === 1) ground = changeGround(ground, { kind: "broadcast" }, tick);
  const output = stepAirtime(connect(air, { ...s, ground, tower }, com), tick, com);
  for (const { transmission: tx, receipt } of output.deliveries) {
    if (tx.original) {
      tower = changeDeparture(tower, { kind: "delivery", transmission: tx.original, receipt }, tick);
      if (tx.source === "pilot" && receipt.status !== "received") notice = "Call interrupted. Wait and try again.";
    } else if (tx.source === "atis" && tx === ground.pending.atis) {
      ground = changeGround(ground, { kind: "delivery", transmission: ground.pending.atis, receipt }, tick);
    } else if (tx.source === "other") {
      const text = heard(output.captions, tick, tx.channelKHz, receipt.status);
      others = others.map(line => line.tick === tx.tick ? { ...line, finished: tick, status: receipt.status, text } : line);
    }
  }

  // The line-up instruction requires the earlier acknowledged Tower hold.
  // A late check-in on a clear path instead receives one direct clearance.
  if (canEnter && tower.position === "short" && traffic === "clear") {
    tower = changeDeparture(tower, { kind: "lineUp" }, tick);
  } else if (tower.position === "aligned") {
    tower = changeDeparture(tower, { kind: "takeoff" }, tick);
  }
  // This trial withdraws immediately following the readback. Even a blocked
  // cancellation takes effect before movement in the same interval.
  if (cancel) {
    const authority = departureAuthority(tower);
    if (authority.roll || authority.entry === "takeoff") {
      tower = changeDeparture(tower, { kind: "cancel", revision: authority.roll ? "towerTakeoff" : "takeoff" }, tick);
    }
  }
  const radio: Radio = {
    ...s, tower, ground, others, notice, air: output.air, busy: output.busy,
    captions: output.captions.length ? [...s.captions, ...output.captions] : s.captions,
  };
  return { ...radio, air: connect(output.air, radio, com) };
}

export function observeRadio({ origin, air, ground, tower, notice, captions, notes, busy }: Radio) {
  const { copies, journal, reportId } = observeGround(ground);
  const submitted = tower.journal.flatMap(({ transmission: tx }) => tx.source === "pilot"
    ? [{ id: origin + tx.id, source: tx.source, tick: tx.tick, text: tx.text, channelKHz: tx.channelKHz }] : []);
  const editor: OutboundSeat["ground"] = {
    journal: [...journal, ...submitted], reportId, copies, turn: tower.turn, notice,
    position: "between", busy: !!tower.pending.pilot, ended: tower.ended,
  };
  return {
    ground: editor, captions, notes, busy, playback: { history: air.history },
    interrupted: air.pending.some(p => p.transmission.source === "pilot" && p.unkeyed),
  };
}

export function reviewRadio({ tower, others, captions }: Radio): TowerRecord[] {
  const lines = tower.journal.map<TowerRecord>(({ transmission: tx, finished, status }) => {
    const { tick, channelKHz, revision, source } = tx;
    const text = source === "pilot" ? tx.text : heard(captions, finished, channelKHz, status ?? "pending");
    return {
      tick, channelKHz, text, finished: finished ?? null, status: status ?? "pending", revision,
      speaker: source === "tower" ? "Tower" : "You", addressedTo: source === "tower" ? "own" : null,
    };
  });
  return [...lines, ...others].sort((a, b) => a.tick - b.tick);
}

import { scheduleAirtime, stepAirtime, type Airtime, type Transmission } from "../../airtime";
import { MAX_CALL_LENGTH } from "../../calls";
import { routeCom, type ComState } from "../../com";
import { copyFields, noteLimit, type GroundCommand, type GroundNotes } from "../../ground";
import type { HomeCommand } from "../../homePhase";
import type { RadioRecord } from "../../homePhase/types";
import { briefLimit, noteVersions } from "../../parkedLesson";
import { copperBroadcast, copperBroadcastText } from "../copperWeather";
import { services } from "./field";
import type { Encounter } from "./traffic";
import type { CopperEntry, CopperReview, Phase } from "./types";
import { copperReply } from "./words";

const tower = services.tower.channelKHz, ground = services.ground.channelKHz;
const prompts = {
  entry: "Skyhawk 734KT, Copper Lake Tower, enter left downwind Runway 27. Report final.",
  land: "Skyhawk 734KT, Runway 27, cleared to land.",
  exit: "Skyhawk 734KT, turn left at Lima. Contact Ground 121.950 when clear.",
  taxi: "Skyhawk 734KT, Copper Lake Ground, taxi to Lake apron via Lima.",
};
type Order = keyof typeof prompts;
type Reply = ReturnType<typeof copperReply>;
type Fix = Readonly<{ phase: Phase; mill: boolean; final: boolean; clear: boolean; inRange: boolean }>;
type Pilot = Readonly<{ request: Reply; order: Order | null; heard: boolean; acknowledged: boolean; fix: Fix; information: boolean }>;
type Grant = Readonly<{ order: Order; tx: Transmission; heard: boolean; confirmed: boolean }>;
type Milestones = Pick<CopperReview, "entryAt" | "landingAt" | "taxiAt">;
export type Radio = Omit<CopperEntry, "plane" | "issue" | "copies"> & Milestones & Readonly<{
  copies: CopperReview["copies"];
  calls: readonly RadioRecord[];
  notice: string | null;
  pilot: Pilot | null;
  grant: Grant | null;
}>;

export function station(input: CopperEntry): Radio | null {
  const { air, busy, captions, submitted, notes, heardAt } = input;
  if (air.pending.some(({ transmission: t }) => t.source !== "atis" || t.channelKHz !== services.atis.channelKHz
    || t.text !== copperBroadcastText)) return null;
  const copies = input.copies ?? [];
  if (copies.length > noteVersions) return null;
  const turn = { sequence: input.turn.sequence + 1 };
  const radio = {
    air, captions, submitted, busy, notes, heardAt, turn, grant: null, pilot: null, notice: null,
    copies, calls: [], entryAt: null, landingAt: null, taxiAt: null,
  };
  const complete = captions.findLast(c => c.channelKHz === services.atis.channelKHz
    && c.notice === null && c.text === copperBroadcastText);
  if (heardAt !== (complete?.tick ?? null) || heardAt !== null && heardAt > air.tick) return null;
  let previous = 0;
  for (const page of copies) {
    const { tick, reportId } = page;
    if (!Number.isSafeInteger(tick) || tick < previous || tick > air.tick || !validNotes(page.notes)
      || reportId !== null && (reportId >= tick || !receivedReport(radio, reportId))) return null;
    previous = tick;
  }
  return radio;
}

function receivedReport(r: Radio, id: number) {
  return id <= r.air.tick && r.captions.some(c => c.tick === id && c.channelKHz === services.atis.channelKHz
    && c.notice === null && c.text === copperBroadcastText);
}

// A clipped repeat preserves earlier reception and existing drafts.
// A fresh page may only link the visible, complete report.
export function currentReportId(r: Radio) {
  if (r.heardAt === null) return null;
  const last = r.captions.findLast(c => c.channelKHz === services.atis.channelKHz);
  return last?.tick === r.heardAt && last.notice === null && last.text === copperBroadcastText ? last.tick : null;
}

export function confirmed(r: Radio, order: Order) {
  return r.grant?.order === order && r.grant.heard && r.grant.confirmed;
}

function validNotes(notes: GroundNotes) {
  return notes && copyFields.every(f => typeof notes[f] === "string" && notes[f].length <= noteLimit);
}

function copy(r: Radio, c: Extract<GroundCommand, { kind: "copy" }>, tick: number) {
  const reportId = c.reportId === undefined ? currentReportId(r) : c.reportId;
  if (r.copies.length >= noteVersions || !validNotes(c.notes) || (reportId !== null && !receivedReport(r, reportId))) return r;
  const notes = Object.fromEntries(copyFields.map(f => [f, c.notes[f]])) as GroundNotes;
  return { ...r, copies: [...r.copies, { tick, reportId, notes }], turn: { sequence: r.turn.sequence + 1 } };
}

function transmit(air: Airtime, source: Transmission["source"], text: string, channelKHz: number, com: ComState, broadcast = false) {
  const tx: Transmission = { source, text, id: (air.lastId[source] ?? 0) + 1, tick: air.tick + 1, channelKHz };
  return { tx, air: scheduleAirtime(air, tx, com, broadcast ? { mode: "broadcast" } : {}) };
}

// Bind the measured position, current order, receipt and transmitter at key
// down. A late last word cannot make an earlier guess count as a readback.
export function request(r: Radio, c: Extract<HomeCommand, { kind: "call" | "copy" | "note" }>,
  com: ComState, fix: Fix): Radio {
  const tick = r.air.tick + 1;
  if (c.kind === "note") {
    return c.after === r.notes.length && c.after < noteVersions && typeof c.text === "string" &&
      c.text.trim() && c.text.length <= briefLimit ? { ...r, notes: [...r.notes, { tick, text: c.text }] } : r;
  }
  if (c.turn !== r.turn) return r;
  if (c.kind === "copy") return copy(r, c, tick);
  if (r.pilot || typeof c.text !== "string" || !c.text.trim() || c.text.length > MAX_CALL_LENGTH) return r;
  const channel = routeCom(com).transmit?.channelKHz;
  if (!channel) return { ...r, notice: "Call not sent. Check radio power." };
  const { air, tx } = transmit(r.air, "pilot", c.text, channel, com);
  const pilot: Pilot = {
    request: copperReply(tx.text), order: r.grant?.order ?? null, heard: !!r.grant?.heard, acknowledged: !!r.grant?.confirmed,
    fix, information: r.heardAt !== null,
  };
  const grant = r.grant?.confirmed && r.grant.tx.channelKHz === channel ? { ...r.grant, confirmed: false } : r.grant;
  const line = { ...tx, source: "pilot" as const };
  return { ...r, air, pilot, grant, submitted: [...r.submitted, line], turn: { sequence: r.turn.sequence + 1 }, notice: null };
}

function issue(r: Radio, order: Order, com: ComState): Radio {
  const channel = order === "taxi" ? ground : tower;
  const { tx, air } = transmit(r.air, order === "taxi" ? "ground" : "tower", prompts[order], channel, com);
  return { ...r, air, grant: { tx, order, heard: false, confirmed: false } };
}

function valid(order: Order, f: Fix) {
  if (order === "taxi") return f.phase === "clear";
  if (order === "exit") return f.phase === "rollout";
  return f.phase === "arrival" && (order === "entry" || f.final && f.clear);
}

function answer(r: Radio, key: Pilot, fix: Fix, channel: number, com: ComState): Radio {
  const { grant } = r;
  const { request: words, order } = key;
  const tick = r.air.tick;
  if (channel === tower && words === "inbound" && key.fix.mill && key.information && fix.phase === "arrival"
    && !grant) return issue(r, "entry", com);
  if (channel === tower && words === "final" && key.fix.final && fix.final && key.fix.clear && fix.clear
    && grant?.order === "entry" && r.entryAt !== null && key.heard && key.acknowledged) return issue(r, "land", com);
  if (channel === ground && words === "clear" && key.fix.phase === "clear" && fix.phase === "clear"
    && !grant) return issue(r, "taxi", com);
  if (grant && order === grant.order && grant.tx.channelKHz === channel && valid(order, key.fix) && valid(order, fix)) {
    if (words === (channel === ground ? "repeatGround" : "repeatTower")) return issue(r, order, com);
    if (words === order && key.heard && grant.heard) {
      return {
        ...r, grant: { ...grant, confirmed: true },
        entryAt: order === "entry" ? tick : r.entryAt,
        landingAt: order === "land" ? tick : r.landingAt,
        taxiAt: order === "taxi" ? tick : r.taxiAt,
      };
    }
  }
  return { ...r, notice: "No matching exchange. Check station, position, received words and callsign." };
}

function record(r: Radio, tx: Transmission, status: RadioRecord["status"], text: string | null): Radio {
  const own = tx.source === "pilot";
  const row: RadioRecord = {
    speaker: own ? "You" : tx.source === "other" ? "Traffic" : tx.source === "tower" ? "Tower" : "Ground",
    tick: tx.tick, finished: r.air.tick, channelKHz: tx.channelKHz, status, text: own ? tx.text : text,
    revision: status === "received" && tx === r.grant?.tx ? r.grant.order : null, addressedTo: null,
  };
  return { ...r, calls: [...r.calls, row] };
}

// Movement uses the previous complete exchange. Deliver words at the close
// of this interval, then queue any new controller reply for the next one.
export function listen(r: Radio, com: ComState, traffic: Encounter, fix: Fix, touchdown: boolean): Radio {
  const tick = r.air.tick + 1;
  let air = copperBroadcast(r.air, tick, com);
  if (traffic.words) air = transmit(air, traffic.source, traffic.words, tower, com, true).air;
  const sample = stepAirtime(air, tick, com, () => fix.inRange);
  r = { ...r, air: sample.air, busy: sample.busy, captions: sample.captions.length ? [...r.captions, ...sample.captions] : r.captions };
  for (const { receipt, transmission: tx } of sample.deliveries) {
    const received = receipt.status === "received";
    if (tx.source === "atis") {
      if (received) r = { ...r, heardAt: tick };
      continue;
    }
    const caption = sample.captions.find(c => c.channelKHz === tx.channelKHz);
    r = record(r, tx, receipt.status, received || receipt.status === "partial" ? caption?.text ?? null : null);
    if (tx.source === "pilot" && r.pilot) {
      const key = r.pilot;
      r = { ...r, pilot: null };
      r = received ? answer(r, key, fix, tx.channelKHz, com) : { ...r, notice: "Call interrupted. Wait and try again." };
    } else if (tx === r.grant?.tx && receipt.status !== "missed") {
      r = { ...r, grant: { ...r.grant, heard: received }, turn: { sequence: r.turn.sequence + 1 }, notice: null };
    }
  }
  return touchdown ? issue(r, "exit", com) : r;
}

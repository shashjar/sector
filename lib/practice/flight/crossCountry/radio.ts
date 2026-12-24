import { scheduleAirtime, startAirtime, stepAirtime, type Airtime, type Transmission, type Receipt } from "../airtime";
import { MAX_CALL_LENGTH } from "../calls";
import { routeCom, type ComState } from "../com";
import { services, type Point } from "../fixtures/localLesson";
import type { GroundCommand } from "../ground";
import { heard as audible, observeRadio, type Radio as Prior } from "../outboundPhase/radio";
import type { OutboundSeat } from "../outboundPhase";
import { briefLimit, noteVersions, type StationCommand } from "../parkedLesson";
import { transfer, understand, working } from "./center";
import { services as copper } from "./copper/field";
import { heardHome, homeExchange, type HomeRadio } from "./homeRadio";
import type { Destination } from "./navigation";
import { broadcast, carrier, copy, covered, receive, reportId, reviseAt, startWeather, type Trial, type WeatherDesk } from "./weather";

type Call = Readonly<{
  tick: number; finished: number | null; channelKHz: number; speaker: "You" | "Center" | "Tower";
  text: string | null; status: Receipt["status"] | "pending";
}>;
type Turn = { sequence: number };
type Instruction = { destination: Destination; id: number; tick: number };
type Handoff = Instruction & { acknowledged: number };
type StationSeat = Pick<OutboundSeat, "captions" | "busy" | "notes">;

export type Radio = StationSeat & Readonly<{
  air: Airtime;
  home?: HomeRadio;
  desk: WeatherDesk;
  turn: Turn;
  submitted: OutboundSeat["ground"]["journal"];
  calls: readonly Call[];
  requested: Destination;
  offered: boolean;
  prompt: { tx: Transmission; target: Destination | null } | null;
  pilot: { tx: Transmission; heard: Instruction | null; order?: Transmission | null } | null;
  heard: Instruction | null;
  transfer: Handoff | null;
  handoffs: readonly Handoff[];
  notice: string | null;
}>;

export function startRadio(tick: number): Radio {
  return {
    air: startAirtime(tick), desk: startWeather(), turn: { sequence: 0 }, calls: [], captions: [], busy: [], notes: [],
    submitted: [], handoffs: [], requested: "alder", offered: false, prompt: null, pilot: null, heard: null, transfer: null, notice: null,
  };
}

export function homeRadio(prior: Prior): Radio {
  const { air, notes, busy, ground: alder } = prior;
  // A detour before landing at Alder may have reached Copper's ATIS.
  // Keep that reception in the earlier stage, never in this fresh desk.
  // The current ATIS slot, if any, continues unmodified in air.
  const captions = prior.captions.filter(c => c.channelKHz !== copper.atis.channelKHz);
  const submitted = observeRadio(prior).ground.journal.filter(row => row.source === "pilot");
  // Keep Alder's journal, saved pages and in-flight loop intact. The
  // cruise summary starts here, after the approach, taxi and departure.
  const desk: WeatherDesk = { alder, copperAt: null, copies: [], receipts: [] };
  return {
    air, captions, notes, busy, submitted, desk, turn: { sequence: prior.tower.turn.sequence + 1 },
    requested: "copper", prompt: null, pilot: null, calls: [], handoffs: [], offered: false,
    heard: null, transfer: null, notice: null, home: {
      beganAt: air.tick, requested: false, order: null, acknowledged: null,
      requestedCenter: false, service: null, lastHeard: "tower",
    },
  };
}

function next(r: Radio) { return { sequence: r.turn.sequence + 1 }; }

export function changePlan(r: Radio): Radio {
  // Discard the old frequency credit. Center cannot know the new plan
  // until the pilot actually calls. An ongoing transmission stays on air.
  return { ...r, turn: next(r), heard: null, transfer: null, notice: null };
}

export function atDesk(r: Radio, d: Destination) {
  const { captions, notes, air, busy, submitted, turn, desk } = r;
  // The reusable editor compares actual ATIS rows to flag a changed
  // issue. Do not carry these rows into another station's editor.
  const journal = d === "alder" && desk.alder.journal.length ? [...desk.alder.journal, ...submitted] : submitted;
  const ground: OutboundSeat["ground"] = {
    copies: desk.copies.filter(c => c.destination === d), reportId: reportId(desk, captions, d), journal,
    position: "between", turn, notice: r.notice, busy: !!r.pilot, ended: false,
  };
  return {
    ground, captions, notes, busy, playback: { history: air.history },
    interrupted: air.pending.some(s => s.transmission.source === "pilot" && s.unkeyed),
  };
}

function open(tx: Transmission): Call {
  const pilot = tx.source === "pilot";
  return { tick: tx.tick, channelKHz: tx.channelKHz, finished: null, speaker: pilot ? "You" : tx.source === "tower" ? "Tower" : "Center",
    status: "pending", text: pilot ? tx.text : null };
}

export function transmit(r: Radio, d: Destination, c: GroundCommand | Extract<StationCommand, { kind: "note" }>, tick: number, com: ComState): Radio {
  if (c.kind === "note") {
    return c.after === r.notes.length && c.after < noteVersions && typeof c.text === "string" && c.text.trim()
      && c.text.length <= briefLimit ? { ...r, notes: [...r.notes, { tick, text: c.text }] } : r;
  }
  if (c.turn !== r.turn) return r;
  if (c.kind === "copy") {
    const desk = copy(r.desk, r.captions, d, c, tick);
    return desk === r.desk ? r : { ...r, desk, turn: next(r), notice: null };
  }
  if (r.pilot || typeof c.text !== "string" || !c.text.trim() || c.text.length > MAX_CALL_LENGTH) return r;
  const channelKHz = routeCom(com).transmit?.channelKHz;
  if (!channelKHz) return { ...r, notice: "Call not sent. Check radio power." };
  const id = Math.max(tick, (r.air.lastId.pilot ?? 0) + 1);
  const tx = { source: "pilot", channelKHz, tick, id, text: c.text } as const;
  const air = scheduleAirtime(r.air, tx, com);
  return {
    ...r, air, turn: next(r), pilot: { tx, heard: r.heard, order: r.home?.order }, submitted: [...r.submitted, tx],
    calls: [...r.calls, open(tx)],
    // A typed intention cannot commit the flight plan or confirm delivery.
    notice: d === "alder" && channelKHz === working && ["divert", "copper"].includes(understand(c.text))
      ? "Card still shows Alder Bend. To divert, change the destination on Card and confirm again with Center." : null,
  };
}

type Context = Readonly<{
  tick: number; age: number; com: ComState; point: Point; trial: Trial; destination: Destination;
  receding: boolean;
}>;

function send(r: Radio, c: Context, text: string, target: Destination | null = null, proactive = false,
  channelKHz = working): Radio {
  if (r.prompt) return r;
  const { tick, com } = c;
  const source = channelKHz === working ? "other" : "tower";
  const id = Math.max(tick, (r.air.lastId[source] ?? 0) + 1);
  const tx: Transmission = { source, channelKHz, id, tick, text };
  const air = scheduleAirtime(r.air, tx, com, { mode: proactive ? "broadcast" : "reply" });
  return { ...r, air, prompt: { tx, target }, calls: [...r.calls, open(tx)] };
}

const closure = (c: Context) => c.trial === "closure" && c.age >= reviseAt;
function offer(r: Radio, c: Context, proactive = false) {
  const target = r.requested;
  const state = { ...r, offered: true, heard: null, transfer: null };
  if (target === "alder" && closure(c)) {
    return send(state, c, "Skyhawk 734KT, Alder Bend unavailable for arrival. Say intentions.", null, proactive);
  }
  if (!covered(c.point, target) || (target === "alder" && c.age < 2161)) {
    return send({ ...state, offered: false }, c, "Skyhawk 734KT, remain this frequency.", null, proactive);
  }
  return send(state, c, transfer(target), target, proactive);
}

function answer(r: Radio, c: Context, call: NonNullable<Radio["pilot"]>, received: boolean): Radio {
  if (!received) return { ...r, notice: "No confirmed exchange. Check the channel." };
  if (r.home) {
    const response = homeExchange(r.home, call.tx, call.order ?? null, c.tick);
    if (response) {
      const state = { ...r, home: response.home, notice: response.notice ?? null };
      return response.reply ? send(state, c, response.reply, null, false, call.tx.channelKHz) : state;
    }
  }
  const report = understand(call.tx.text);
  if (report === "other") return { ...r, notice: "No reply for N734KT. Check the station and identification." };
  if (report === "negative") return r;
  if (report === "divert") return offer({ ...r, requested: "copper" }, c);
  if (report === "repeat" || report === "alder" || report === "copper") {
    if (call.heard && call.heard === r.heard && call.heard.destination === report && c.destination === report
      && !(report === "alder" && closure(c))) {
      if (r.transfer?.id === call.heard.id) return r;
      const transfer = { ...call.heard, acknowledged: c.tick };
      return { ...r, transfer, handoffs: [...r.handoffs, transfer] };
    }
    return offer(r, c);
  }
  return send({ ...r, heard: null, transfer: null }, c, "Skyhawk 734KT, say again.");
}

export function advanceRadio(old: Radio, c: Context) {
  const { com, tick, age, point } = c;
  const issued = broadcast(old.desk, old.air, tick, com, c.trial, age);
  let r: Radio = { ...old, ...issued };
  if (!r.pilot && !r.prompt) {
    if (!r.home && age === 1001) r = send(r, c, "Skyhawk 734KT, traffic near the dam, eastbound, three thousand five hundred.", null, true);
    else if (!r.home && age === 1261 && c.receding) r = send(r, c, "Skyhawk 734KT, traffic no longer a factor.", null, true);
    else if (r.home?.service !== null && !r.offered && ((r.requested === "alder" && age >= 2161) || r.requested === "copper") && covered(point, r.requested)) {
      r = offer(r, c, true);
    }
  }
  const out = stepAirtime(r.air, tick, com, tx => {
    if (old.home && tx.channelKHz === services.tower.channelKHz) return covered(point, "alder");
    return tx.source === "pilot" ? tx.channelKHz === working : carrier(point, tx);
  });
  r = { ...r, air: out.air, busy: out.busy,
    captions: out.captions.length ? [...r.captions, ...out.captions] : r.captions };
  for (const { transmission: tx, receipt } of out.deliveries) {
    if (tx.source === "atis") {
      r = { ...r, desk: receive(r.desk, tx, receipt, tick) };
      continue;
    }
    const status = receipt.status;
    r = { ...r, calls: r.calls.map(line => line.finished === null && line.tick === tx.tick
      && (line.speaker === "You") === (tx.source === "pilot")
      ? { ...line, status, finished: tick, text: line.speaker === "You" ? line.text : audible(out.captions, tick, tx.channelKHz, status) }
      : line) };
    if (r.pilot?.tx === tx) r = answer({ ...r, pilot: null }, c, r.pilot, status === "received");
    else if (r.prompt?.tx === tx) {
      const { target } = r.prompt;
      const heard = target && status === "received" ? { destination: target, id: tx.id, tick } : r.heard;
      if (r.home && status === "received") {
        r = { ...r, home: target ? { ...r.home, lastHeard: "transferred" } : heardHome(r.home, tx, tick) };
      }
      r = { ...r, prompt: null, heard, turn: status === "missed" ? r.turn : next(r) };
    }
  }
  return r;
}

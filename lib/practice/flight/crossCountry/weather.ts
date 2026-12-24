import { scheduleAirtime, type Airtime, type Caption, type Transmission } from "../airtime";
import type { ComState } from "../com";
import { services, type Point } from "../fixtures/localLesson";
import {
  changeGround, copyFields, groundWeather, noteLimit, observeGround, startGround,
  type GroundCommand, type GroundNotes, type GroundWorld,
} from "../ground";
import { noteVersions } from "../parkedLesson";
import { prepareWeather } from "../weather";
import { services as copper } from "./copper/field";
import { copperBroadcast, copperBroadcastText } from "./copperWeather";
import { stationRange, type Destination } from "./navigation";

export type Trial = "normal" | "closure";
export const reviseAt = 1200;
export const closeAt = 4800;
const initial = groundWeather.observation;
const prepared = prepareWeather({ startUtcSec: 18 * 3600, issues: [
  { tick: 0, conditions: initial },
  { tick: reviseAt, conditions: { ...initial, revision: 2, notice: "Airport closes at 1804Z." } },
  { tick: closeAt, conditions: { ...initial, revision: 3, runway: null, notice: "Airport closed." } },
] });
if (!prepared.ok) throw new Error(prepared.path);
const issues = prepared.timeline;

// Horizontal radio contour chosen for the paper exercise. At 45 m/s
// from the dam, Alder Bend comes into range on the 221st committed step.
export function covered(point: Point, d: Destination) {
  return stationRange(point, d) <= 18226;
}

export type Copy = Readonly<{
  tick: number; destination: Destination; reportId: number | null; notes: GroundNotes;
}>;
export type WeatherDesk = Readonly<{
  alder: GroundWorld;
  copperAt: number | null;
  copies: readonly Copy[];
  // ID is the original report reference used in the station's notebook.
  // Air history can roll over before a change of plan is reviewed.
  receipts: readonly { destination: Destination; revision: number; id: number; tick: number }[];
}>;

export function startWeather(): WeatherDesk {
  return { alder: startGround("ramp"), copperAt: null, copies: [], receipts: [] };
}

// Ground owns the continuing Alder report loop. Reserve each actual
// on-air ID once across the two 12-second loops, even out of coverage.
export function broadcast(desk: WeatherDesk, air: Airtime, tick: number, com: ComState, trial: Trial, age: number) {
  let { alder } = desk;
  if (trial === "closure" && (age === reviseAt || age === closeAt)) {
    alder = { ...alder, weather: issues[age === reviseAt ? 1 : 2].report };
  }
  if (tick % 240 === 1) {
    alder = changeGround(alder, { kind: "broadcast" }, tick);
    const tx = alder.pending.atis;
    if (tx) {
      // The local flight always has an active runway. The closed field
      // explicitly has none. Never speak "Runway null in use".
      if (alder.weather.runway === null) {
        const text = "Alder Bend information Charlie. 1804Z. Wind calm. Altimeter 29.92. Airport closed.";
        alder = { ...alder, pending: { ...alder.pending, atis: { ...tx, text } } };
      }
      air = scheduleAirtime(air, alder.pending.atis!, com);
    }
    air = copperBroadcast(air, tick, com);
    alder = { ...alder, serial: Math.max(alder.serial, air.lastId.atis!) };
  }
  return { desk: alder === desk.alder ? desk : { ...desk, alder }, air };
}

type Reception = Parameters<typeof changeGround>[1] & { kind: "delivery" };
export function receive(desk: WeatherDesk, tx: Transmission, receipt: Reception["receipt"], tick: number): WeatherDesk {
  if (tx.source !== "atis") return desk;
  const record = (destination: Destination, revision: number, id: number) =>
    [...desk.receipts, { destination, revision, id, tick }];
  if (tx.channelKHz === copper.atis.channelKHz && tx.text === copperBroadcastText && receipt.status === "received") {
    return { ...desk, copperAt: tick, receipts: record("copper", 1, tick) };
  }
  const transmission = desk.alder.pending.atis;
  if (tx !== transmission || !transmission) return desk;
  const alder = changeGround(desk.alder, { kind: "delivery", transmission, receipt }, tick);
  const receipts = receipt.status === "received" && transmission.report
    ? record("alder", transmission.report.revision, tx.id) : desk.receipts;
  return { ...desk, alder, receipts };
}

export function reportId(desk: WeatherDesk, captions: readonly Caption[], destination: Destination) {
  if (destination === "alder") return observeGround(desk.alder).reportId;
  const last = captions.findLast(c => c.channelKHz === copper.atis.channelKHz);
  return last && last.tick === desk.copperAt ? last.tick : null;
}

export function copy(desk: WeatherDesk, captions: readonly Caption[], destination: Destination,
  c: Extract<GroundCommand, { kind: "copy" }>, tick: number) {
  if (!c.notes || desk.copies.filter(page => page.destination === destination).length >= noteVersions || copyFields.some(f =>
    typeof c.notes[f] !== "string" || c.notes[f].length > noteLimit)) return desk;
  const notes = Object.fromEntries(copyFields.map(f => [f, c.notes[f]])) as GroundNotes;
  const id = c.reportId === undefined ? reportId(desk, captions, destination) : c.reportId;
  let { alder } = desk;
  if (destination === "alder") {
    alder = changeGround(alder, { ...c, notes, reportId: id, turn: alder.turn }, tick);
    if (alder === desk.alder) return desk;
  } else if (id !== null && !desk.receipts.some(row => row.destination === "copper" && row.id === id)) return desk;
  return { ...desk, alder, copies: [...desk.copies, { tick, destination, notes, reportId: id }] };
}

export function carrier(point: Point, tx: Transmission) {
  if (tx.channelKHz === services.atis.channelKHz) return covered(point, "alder");
  if (tx.channelKHz === copper.atis.channelKHz) return covered(point, "copper");
  return true;
}

// Detached Center review only. Show when an issue existed independently
// of reception. A blank page, a guessed code or another field's Alfa
// cannot create a copy of it. No hidden script is returned.
export function weatherHistory(desk: WeatherDesk, beganAt: number) {
  function summary(destination: Destination, revision: number, tick: number) {
    const rows = desk.receipts.filter(r => r.destination === destination && r.revision === revision);
    const copy = desk.copies.find(page => page.destination === destination &&
      rows.some(r => r.id === page.reportId && r.tick < page.tick)
      && copyFields.some(key => page.notes[key].trim()));
    return {
      destination, issuedAt: beganAt + tick, firstHeard: rows[0]?.tick ?? null,
      firstCopy: copy?.tick ?? null,
    };
  }
  const alder = issues.slice(0, desk.alder.weather.revision).map(i => summary("alder", i.report.revision, i.tick));
  return [...alder, summary("copper", 1, 0)];
}

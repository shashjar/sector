import { mhz } from "../../avionics";
import { scheduleAirtime, startAirtime, stepAirtime, type Transmission } from "../airtime";
import { MAX_CALL_LENGTH, parseCall } from "../calls";
import { routeCom, type ComState } from "../com";
import type { AirSample } from "../dynamics";
import { field, services, start, traffic } from "../fixtures/localLesson";
import type { Targets } from "../trafficView";
import { issue, type Trial } from "./report";

export const working = 122450;
export const atis = services.atis.channelKHz;
export const tower = services.tower.channelKHz;
export const horizon = 3000;
export const coverageFrom = 221;

type Message = Transmission & (
  | { kind: "weather"; revision: number; line: number }
  | { kind: "traffic" | "passing" | "handoff" | "overlap" | "pilot" }
);
type Delivery = ReturnType<typeof stepAirtime<Message>>["deliveries"][number];
export type Call = { kind: "call"; text: string; turn: object };
export type Station = Readonly<{
  air: ReturnType<typeof startAirtime<Message>>;
  busy: readonly number[];
  log: readonly Delivery[];
  turn: object;
  firstTuned: number | null;
  firstMonitor: number | null;
  firstStaged: number | null;
  firstTower: number | null;
}>;

export function startStation(): Station {
  return {
    air: startAirtime<Message>(), busy: [], log: [], turn: {},
    firstTuned: null, firstMonitor: null, firstStaged: null, firstTower: null,
  };
}

// The second shape is an independent eastbound pass, 45 m/s, 3,500 ft
// MSL. The other local trainer remains parked. Geometry is never a claim
// that either aircraft or a call was seen or understood.
export function targets(tick: number): Targets {
  const [x, y] = field.landmarks.dam;
  const { positionM, headingTrueDeg } = traffic[0];
  return { tick, shapes: [{ positionM, headingTrueDeg }, {
    positionM: [x + (tick - 1030) * 2.25, y + 3000, (3500 - field.elevationFtMsl) * 0.3048],
    headingTrueDeg: 90,
  }] };
}

function receding(tick: number, own: AirSample) {
  const [x, y] = targets(tick).shapes[1].positionM;
  const [east, north] = own.positionM, [vx, vy] = own.groundMps;
  return x > east && (x - east) * (45 - vx) - (y - north) * vy > 0;
}

// Each loop has fresh airtime IDs, never a new issue just for looping.
// These short scripted transmissions are independent of the receiver.
function broadcast({ air }: Station, trial: Trial, tick: number, com: ComState, own: AirSample) {
  const report = issue(trial, tick);
  const index = report.lines.findIndex(l => l.start === (tick - 1) % 400 + 1);
  if (index >= 0) {
    const { text, duration } = report.lines[index];
    const tx: Message = { id: tick, source: "atis", kind: "weather", channelKHz: atis, tick, text,
      line: index, revision: report.revision };
    air = scheduleAirtime(air, tx, com, { duration });
  }
  function onWorking(kind: "traffic" | "passing" | "handoff" | "overlap", text: string) {
    const tx: Message = { id: tick * 2 + Number(kind === "overlap"), source: "other", tick,
      channelKHz: working, kind, text };
    air = scheduleAirtime(air, tx, com, { duration: 80 });
  }
  if (tick === 1001) onWorking("traffic", "Skyhawk 734KT, traffic near the dam, eastbound, three thousand five hundred.");
  if (tick === 1261 && trial !== "traffic" && receding(tick, own)) {
    onWorking("passing", "Skyhawk 734KT, traffic no longer a factor.");
  }
  if (tick === 2161) {
    onWorking("handoff", "Skyhawk 734KT, contact Alder Bend Tower " + mhz(tower) + ".");
    if (trial === "overlap") onWorking("overlap", "Lake Center, Skylane 672RP, request.");
  }
  return air;
}

export function key(s: Station, command: Call, tick: number, com: ComState): Station {
  const path = routeCom(com).transmit;
  if (!path || s.turn !== command.turn || s.air.pending.some(p => p.transmission.source === "pilot")
    || typeof command.text !== "string" || !command.text.trim() || command.text.length > MAX_CALL_LENGTH) return s;
  const tx: Message = { id: tick, source: "pilot", tick, text: command.text, kind: "pilot", channelKHz: path.channelKHz };
  // A brief traffic response takes 3 s. Allow at least 4 s for a
  // frequency readback and proportionately longer for long transmissions.
  const floor = /tower|\d[.]\d/i.test(tx.text) ? 80 : 60;
  const duration = Math.max(floor, Math.ceil(tx.text.length / 16) * 20);
  const air = scheduleAirtime(s.air, tx, com, { duration });
  return { ...s, air, turn: {}, firstTower: path.channelKHz === tower ? tick : s.firstTower };
}

export function advanceStation(s: Station, trial: Trial, tick: number, com: ComState, own: AirSample) {
  const scheduled = broadcast(s, trial, tick, com, own);
  const { air, busy, deliveries } = stepAirtime(scheduled, tick, com, tx =>
    tx.source === "atis" ? tick >= coverageFrom : tx.source !== "pilot" || [tower, working].includes(tx.channelKHz));
  // A receiver change on the first Tower tick has not yielded a
  // reception sample yet. Keep the completed pre-call interval separate.
  const beforeContact = !s.firstTower;
  const route = routeCom(com);
  const radios = [com.radio[1], com.radio[2]];
  const station: Station = {
    ...s, air, busy,
    log: deliveries.length ? s.log.concat(deliveries) : s.log,
    firstTuned: s.firstTuned ?? (beforeContact && com.powered && radios.some(r => r.active === atis) ? tick : null),
    firstMonitor: s.firstMonitor ?? (beforeContact && route.receive.some(r => r.channelKHz === atis) ? tick : null),
    firstStaged: s.firstStaged ?? (beforeContact && com.powered && radios.some(r => r.standby === mhz(tower)) ? tick : null),
  };
  const contact = deliveries.some(d => d.transmission.kind === "pilot" && d.transmission.channelKHz === tower);
  return { station, contact };
}

// A narrow, review-only comparison. No acknowledgement of delivery,
// clearance, visual contact or inferred pilot intent from free text.
function readback(text: string) {
  const c = parseCall(text);
  const f = c.fields.find(f => f.kind === "frequency");
  return c.intent === "readback" && c.aircraft === start.callsign && !c.issues.length
    && c.fields.length === 2 && f?.unit === "MHz" && f.value === mhz(tower)
    && f.action === "contact" && (f.target === "Tower" || f.target === services.tower.station);
}

export function exchange(log: readonly Delivery[], through: number) {
  const complete = log.filter(d => d.end - 1 <= through);
  const handoff = complete.find(d => d.transmission.kind === "handoff");
  const reply = handoff?.receipt.status === "received" ? complete.find(d =>
    d.start >= handoff.end && d.transmission.kind === "pilot" && d.transmission.channelKHz === working
    && d.receipt.status === "received" && readback(d.transmission.text)) : undefined;
  const contact = log.find(d => d.transmission.kind === "pilot" && d.transmission.channelKHz === tower);
  return { handoff, reply, contact };
}

import { mhz } from "../../avionics";
import type { Caption } from "../airtime";
import type { Task } from "../coach";
import { routeCom } from "../com";
import type { InstrumentSeat } from "../indications";
import type { Receipt } from ".";

export const cruise: Task = {
  id: "cruise", question: "What could you prepare now?",
  hint: "Which jobs would compete for your attention closer to the field?",
  example: "I’d make room for the weather, check my radio setup and decide when to turn back. I’d keep flying and looking outside while I listen.",
};

const value = (n: number | null, unit: string) => n === null ? "—" : Math.round(n) + unit;

function receipt(line: Caption): Receipt {
  return { tick: line.tick, channel: mhz(line.channelKHz), text: [line.notice, line.text].filter(Boolean).join(" · ") };
}

type Cockpit = {
  reading: InstrumentSeat;
  surface: { speedMps: number } | null;
  captions: readonly Caption[];
  busy: readonly number[];
};

export function scanPanel({ reading, surface, captions, busy }: Cockpit, sending: boolean, after?: number) {
  const { com, headingMagDeg, airspeedKt, altitudeFtMsl, rpm } = reading.readings;
  const { transmit, receive } = routeCom(com);
  const tx = transmit ? "TX " + mhz(transmit.channelKHz) : com.powered ? "No transmitter" : "Radio off";
  const rx = receive.map(row => mhz(row.channelKHz)).join(" + ");
  const line = captions.at(-1);
  // A live frame or text step may deliver more than one caption. Only
  // walk the new portion of the pilot's log, including equal-tick calls.
  let first = captions.length - 1;
  while (after !== undefined && first > 0 && captions[first - 1].tick > after) first--;
  return {
    radio: sending || receive.some(row => busy.includes(row.channelKHz)),
    routing: tx + (rx ? " · RX " + rx : "") + (sending ? " · Sending" : ""),
    panel: [
      value(headingMagDeg, "°M"), surface ? surface.speedMps.toFixed(1) + " m/s ground" : value(airspeedKt, " kt"),
      value(altitudeFtMsl, " ft MSL"), value(rpm, " rpm"),
    ].join(" · "),
    heard: line ? receipt(line) : null,
    ...(first < captions.length - 1 && { earlier: captions.slice(first, -1).map(receipt) }),
  };
}

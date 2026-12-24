// Continuing departure only. A Tower frequency instruction, the pilot's
// readback, Center contact and the final regional handoff are separate.
import type { Transmission } from "../airtime";
import { services } from "../fixtures/localLesson";
import { working } from "./center";
import { pilotWords } from "./copper/words";

export const homeWords = {
  change: "Alder Bend Tower, Skyhawk 734KT, request frequency change to Lake Center.",
  readback: "Lake Center 122.450, Skyhawk 734KT.",
  contact: "Lake Center, Skyhawk 734KT, request Copper Lake.",
} as const;

const change = "Skyhawk 734KT, contact Lake Center 122.450.";
const contact = "Skyhawk 734KT, Lake Center, remain this frequency.";
const repeat = "Skyhawk 734KT, say again.";

export type HomeRadio = Readonly<{
  beganAt: number;
  requested: boolean;
  order: Transmission | null;
  acknowledged: number | null;
  requestedCenter: boolean;
  service: number | null;
  lastHeard: "tower" | "center" | "enroute" | "transferred";
}>;

// Only a complete receipt can change the visible station cue. A wrong
// readback does not retrospectively erase the pilot's earlier reception.
export function heardHome(home: HomeRadio, tx: Transmission, tick: number): HomeRadio {
  if (tx.source === "tower" && tx.text === change) return { ...home, order: tx, lastHeard: "center" };
  if (tx.channelKHz === working && tx.text === contact) return { ...home, service: tick, lastHeard: "enroute" };
  return home;
}

const request = /^(?:departing west(?:bound)? )?request(?:ing)? (?:a )?frequency change(?: to lake center)?$/;
const frequency = /^(?:(?:contact |over to |chang(?:e|ing) to )?lake center (?:on )?122\.450?|122\.450? (?:for )?lake center)$/;
type Exchange = Readonly<{ home: HomeRadio; reply?: string; notice?: string }>;

// Null delegates to the established Center exchange. Caller verifies
// actual reception, coverage and any overlap before interpreting words.
export function homeExchange(home: HomeRadio, tx: Transmission, atKey: Transmission | null, tick: number): Exchange | null {
  const silent = { home, notice: "No confirmed exchange. Check the station, channel and identification." };
  if (tx.channelKHz === services.tower.channelKHz && home.service === null) {
    const call = pilotWords(tx.text, ["alder bend tower", "tower"]);
    if (!call?.identified) return silent;
    if ((call.address && request.test(call.action)) || (home.requested && call.action === "say again")) {
      return { home: { ...home, requested: true, order: null, acknowledged: null, requestedCenter: false }, reply: change };
    }
    const value = call.action.replace(/\bone two two point four five(?: zero)?\b/, "122.45");
    if (frequency.test(value) && atKey && home.order === atKey) return { home: { ...home, acknowledged: tick } };
    return { home: { ...home, acknowledged: null, requestedCenter: false }, reply: repeat };
  }
  if (tx.channelKHz !== working || !home.acknowledged) return silent;
  if (home.service !== null) return null;
  const call = pilotWords(tx.text, ["lake center"]);
  if (!call?.identified) return silent;
  if ((call.address && /^request(?:ing)? (?:flight following to )?copper lake$/.test(call.action))
    || (home.requestedCenter && call.action === "say again")) {
    return { home: { ...home, requestedCenter: true }, reply: contact };
  }
  return { home, reply: repeat };
}

import { parseCall, type ParsedCall } from "../calls";
import { services, start } from "../fixtures/localLesson";
import type { Exit } from "../parking/motion";
import { radioRequest } from "../readback";

// A distinct identity is not the same as an unknown one. A contradictory
// call without identification can dispute a readback but cannot repair it.
export function identity(call: ParsedCall) {
  if (call.aircraft && call.aircraft !== start.callsign) return "other";
  if (call.station && call.station !== services.ground.station && call.station !== "Ground") return "other";
  if (!call.aircraft || call.issues.some(i => i.kind === "aircraft" || i.kind === "station")) return "unknown";
  return "own";
}

/** A bare Ground token inside another field's address is not a call to us. */
export function addressed(call: ParsedCall) {
  if (!call.station || identity(call) !== "own") return false;
  const prefix = call.fields.find(field => field.kind === "station")?.start;
  if (prefix === undefined) return false;
  const aircraft = call.fields.find(field => field.kind === "aircraft");
  const before = aircraft && aircraft.end <= prefix
    ? call.text.slice(0, aircraft.start) + call.text.slice(aircraft.end, prefix)
    : call.text.slice(0, prefix);
  return !/[^\s,.]/.test(before);
}

export function interruptsTaxi(text: string) {
  return identity(parseCall(text)) !== "other";
}

// Keep every original word outside the station and callsign. Do not
// silently join across an embedded name, drop a correction or include a
// movement already consumed before the stop on Foxtrot.
export function readback(call: ParsedCall, from: Exit | "F") {
  if (radioRequest(call) === "repeat") return "repeat";
  const body: string[] = [];
  let i = 0;
  for (const field of call.fields) {
    if (field.kind !== "station" && field.kind !== "aircraft") continue;
    body.push(call.text.slice(i, field.start));
    i = field.end;
  }
  body.push(call.text.slice(i));
  const words = body.filter(part => /[^\s,.]/.test(part));
  if (words.length !== 1) return "verify";
  const phrase = words[0].toLowerCase().replace(/[,\s]+/g, " ").trim().replace(/\.$/, "").trim();
  const match = /^(?:taxi(?:ing)? )?(?:to (?:the )?west ramp(?: stand)? via (.+)|via (.+) to (?:the )?west ramp(?: stand)?)$/.exec(phrase);
  if (!match) return "verify";
  const path = /^(?:(delta|echo|d|e) (?:and )?)?(?:foxtrot|f)$/.exec(match[1] ?? match[2]);
  return path && (path[1]?.[0].toUpperCase() ?? "F") === from ? "match" : "verify";
}

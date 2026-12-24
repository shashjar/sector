import { mhz } from "../../avionics";
import { services } from "../fixtures/localLesson";
import { services as copper } from "./copper/field";
import { pilotWords } from "./copper/words";
import type { Destination } from "./navigation";

export const working = 122450;
export const centerWords = {
  negative: "Negative contact, Skyhawk 734KT.",
  repeat: "Lake Center, Skyhawk 734KT, say again.",
  divert: "Lake Center, Skyhawk 734KT, request Copper Lake.",
  alder: "Alder Bend Tower 119.850, report over Quarry, N734KT.",
  copper: "Copper Lake Tower 118.650, report over Mill, N734KT.",
} as const;

type Report = Destination | "divert" | "repeat" | "negative" | "other" | "unclear";
const alder = /^(?:(?:contact |over to |chang(?:e|ing) to )?(?:alder bend )?tower (?:on )?119\.850?|119\.850? (?:for )?(?:alder bend )?tower)$/;
const lake = /^(?:(?:contact |over to |chang(?:e|ing) to )?(?:copper lake )?tower (?:on )?118\.650?|118\.650? (?:for )?(?:copper lake )?tower)$/;

export function understand(text: string): Report {
  const call = pilotWords(text, ["lake center"]);
  if (!call) return "other";
  const action = call.action
    .replace(/\bone one (?:nine|niner) point eight five(?: zero)?\b/, "119.85")
    .replace(/\bone one eight point six five(?: zero)?\b/, "118.65");
  if (action === "say again") return "repeat";
  if (action === "negative contact") return "negative";
  if (call.address && /^(?:request (?:diversion to )?|diverting to )copper lake$/.test(action)) return "divert";
  // An optional report readback must match the assigned point, even
  // when both the station and frequency are correct.
  if (alder.test(action.replace(/ (?:will )?report (?:over )?(?:the )?quarry$/, ""))) return "alder";
  if (lake.test(action.replace(/ (?:will )?report (?:over )?(?:the )?mill$/, ""))) return "copper";
  return "unclear";
}

export function transfer(destination: Destination) {
  const { tower } = destination === "alder" ? services : copper;
  const fix = destination === "alder" ? "Quarry" : "Mill";
  return `Skyhawk 734KT, change to ${tower.station} ${mhz(tower.channelKHz)}, report over ${fix}.`;
}

import { briefingLinks } from "../briefingLinks";

export const handbook = "https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentNumber/91-92";
export const evidence = [
  {
    id: "metar", title: "METARs", href: briefingLinks.weather + "data/metar/",
    question: "Compare recent observations at both ends and along the route. Where is coverage missing?",
    sample: "14:40Z · Harbor 24008KT 10SM SCT020 · Valley 26006KT 10SM BKN045. No station at the pass.",
  },
  {
    id: "taf", title: "TAFs", href: briefingLinks.weather + "data/metar/",
    question: "Which forecast periods include arrival and return? Check amendments and temporary conditions.",
    sample: "Issued 14:20Z · Valley 15–21Z · 26008KT P6SM BKN040 TEMPO 1517/1520 3SM -RA BR BKN012. Harbor has no TAF.",
  },
  {
    id: "wind", title: "Winds aloft", href: briefingLinks.weather + "data/windtemp/",
    question: "Record forecast levels, valid times and winds. What changes in groundspeed, time and fuel?",
    sample: "Forecast nearest the ridge · 15–21Z · 6,000 ft MSL · from 270° true at 25 kt. Lower levels missing.",
  },
  {
    id: "pirep", title: "Pilot reports", href: briefingLinks.weather + "data/pirep/",
    question: "Look for altitude, aircraft type, location and observation time. Where could conditions differ?",
    sample: "14:25Z · Single-engine trainer · 8 NM west of the pass at 5,500 ft MSL · moderate turbulence. No later reports.",
  },
  {
    id: "advisory", title: "Advisories", href: briefingLinks.weather + "gfa/",
    question: "Check applicable advisories. Compare boundaries, altitudes, hazards and timing with both legs.",
    sample: "Mountain obscuration outlook · ridge including the pass · valid at 18Z. Terrain may be hidden in cloud.",
  },
] as const;

export const sampleStops = ["Harbor · 15:00Z", "Ridge pass · 15:25Z", "Valley · 15:50Z"];
export const sampleReturn = "Valley at 18:15Z via the pass to Harbor by 19:15Z";
export const sampleRoute = "Day 15 · Eastbound day VFR with your instructor. Brief at 14:50Z. Times are targets only.";

export type Product = typeof evidence[number]["id"];
export type Findings = Record<Product, string>;
export type Briefing = {
  sample: boolean;
  route: string;
  stops: string[];
  inbound: string;
  reports: Findings;
};
export type ResponseNote = { changes: string; decision: string };

export function buildBriefing(input?: { route: string; stops: string; inbound: string }): Briefing | null {
  const sample = !input;
  const route = input ? input.route.trim() : sampleRoute;
  const stops = input ? input.stops.split(/\r?\n/).map(line => line.trim()).filter(Boolean) : sampleStops;
  const inbound = input ? input.inbound.trim() : sampleReturn;
  if (!route || stops.length < 3 || stops.length > 12 || !inbound) return null;
  return {
    sample, route, stops, inbound,
    reports: Object.fromEntries(evidence.map(p => [p.id, sample ? p.sample : ""])) as Findings,
  };
}

export function checkpoints(plan: Briefing) {
  return [...plan.stops, plan.inbound].map((title, i) => {
    const returning = i === plan.stops.length;
    const stage = returning ? "Return flight" : i === 0 ? "Departure"
      : i === plan.stops.length - 1 ? "Destination" : "Checkpoint " + i;
    const sample = [
      "Harbor’s observation describes one place and time. Neither the missing local forecast nor the Valley TAF tells you what the pass looks like.",
      "Compare the pilot report’s time and position with your crossing. The reported turbulence and missing lower-level winds leave uncertainty about the ridge.",
      "The temporary group begins after the target arrival. A delay could bring reduced visibility and a lower ceiling into the arrival window.",
      "The return overlaps the temporary group. A westbound leg could face a headwind and the pass could be obscured. Reassess daylight, fuel, alternatives and the option to stay.",
    ][i];
    const cue = returning
      ? "Recheck changed forecasts and winds in the opposite direction. Which reports will need replacing? What could keep you overnight?"
      : "Compare the point, altitude and time with your reports. How far away is the nearest observation? What could a delay change?";
    return { title, stage, cue, reflection: plan.sample ? sample : "Identify an assumption that needs verification. Compare the closest observation with the forecast window and the limits you agreed on with your instructor." };
  });
}

export function briefingText(plan: Briefing, notes: ResponseNote[], notices: NoticeNotes) {
  return [
    "SECTOR · " + (plan.sample ? "FICTIONAL EXAMPLE" : "LEARNER NOTES") + " · STUDY ONLY · NOT A CURRENT BRIEFING",
    plan.route,
    ...evidence.map(p => p.title + "\n" + plan.reports[p.id]),
    ...checkpoints(plan).map(({ title, stage }, i) =>
      [stage + " · " + title, "Conditions", notes[i].changes, "Decision", notes[i].decision].join("\n")),
    ...noticeFields.map(({ title, id, clue }) =>
      [title, plan.sample ? clue : "", notices[id]].filter(Boolean).join("\n")),
  ].join("\n\n");
}

export const noticeFields = [
  {
    id: "notam", title: "Airport and route NOTAMs",
    clue: "Valley’s only runway is closed for repairs from 17:30Z to 19:00Z. The closure could be extended.",
    question: "Which facilities or runways are affected? Record closures and other notices. Explain the impact on arrival, a delay and your return.",
  },
  {
    id: "tfr", title: "Temporary flight restrictions",
    clue: "A restriction covers the pass from 16:30Z to 21:00Z, surface through 10,000 ft MSL. Your exercise flight has no authorization to enter.",
    question: "Where do the boundaries, heights and times overlap the flight? What would you verify in the full NOTAM?",
  },
  {
    id: "revision", title: "Revise the plan", clue: "",
    question: "What would you change or postpone? Revisit weather, timing, fuel and alternatives. What would you confirm with Flight Service?",
  },
] as const;

export type NoticeNotes = Record<typeof noticeFields[number]["id"], string>;

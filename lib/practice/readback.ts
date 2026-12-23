import { spellOut } from "../phonetics";

type Detail = {
  label: string;
  hint: string;
  script: string;
  alternatives?: string[];
  mode?: "numeric" | "decimal";
};

type Call = {
  title: string;
  station: string;
  context: string;
  controller: string;
  reply: string;
  details: Detail[];
  takeaway: string;
  question: string;
};

// Each call stands alone. Similar registrations are intentional.
function cessna(id: string, call: Call): Call {
  const spoken = "Cessna " + spellOut(id, true);
  return {
    ...call,
    controller: spoken + ", " + call.controller,
    reply: call.reply + ", " + spoken + ".",
    details: [
      { label: "Callsign", hint: "Full N-number", script: "N" + id, alternatives: ["Cessna " + id, spoken] },
      ...call.details,
    ],
  };
}

export const readbacks = [
  cessna("246SP", {
    title: "Taxi",
    station: "Birch Ground",
    context: "You’re taxiing back to the ramp at an airport with parallel runways.",
    controller: "Birch Ground, hold short of runway two eight right.",
    reply: "Hold short of runway two eight right",
    details: [
      { label: "Action", hint: "In words", script: "Hold short", alternatives: ["Hold short of", "Holding short", "Holding short of"] },
      { label: "Runway", hint: "No. and side", script: "28R", alternatives: ["28 R", "28 right", "Runway 28R", "Runway 28 right", "Two eight right", "Runway two eight right"] },
    ],
    takeaway: "Read back the hold and the full runway designator. The side distinguishes two different runways.",
    question: "How would you ask Ground to repeat a runway side you missed?",
  }),
  cessna("264SP", {
    title: "Vector",
    station: "Birch Departure",
    context: "You’re airborne and listening for a turn and an altitude assignment.",
    controller: "turn left heading zero eight zero, climb and maintain four thousand.",
    reply: "Left heading zero eight zero, climb and maintain four thousand",
    details: [
      { label: "Turn", hint: "Direction", script: "Left", alternatives: ["Turn left"] },
      { label: "Heading", hint: "Three digits", script: "080", alternatives: ["Zero eight zero", "Heading 080", "Heading zero eight zero"], mode: "numeric" },
      { label: "Vertical instruction", hint: "In words", script: "Climb and maintain" },
      { label: "Altitude (ft)", hint: "Digits", script: "4,000", alternatives: ["4000", "4000 ft", "4,000 ft", "Four thousand"], mode: "numeric" },
    ],
    takeaway: "Keep the turn and altitude in the order given. The three-digit heading starts with zero.",
    question: "What if the heading was clear but two aircraft had similar callsigns?",
  }),
  cessna("628KA", {
    title: "Handoff",
    station: "Birch Approach",
    context: "You’re inbound. Listen for the next station and its frequency.",
    controller: "contact Birch Tower one one eight point six five.",
    reply: "Contact Birch Tower one one eight point six five",
    details: [
      { label: "Instruction", hint: "In words", script: "Contact" },
      { label: "Next station", hint: "Name and role", script: "Birch Tower" },
      { label: "Frequency (MHz)", hint: "With decimal", script: "118.65", alternatives: ["118.650", "One one eight point six five", "One one eight point six fife"], mode: "decimal" },
    ],
    takeaway: "Acknowledge the change before switching. In this drill, include the station and frequency to double-check your copy.",
    question: "What would you say if you missed the digits after the point?",
  }),
  cessna("426SP", {
    title: "Code",
    station: "Lake Center",
    context: "You’ve requested flight following. Listen for your transponder code.",
    controller: "squawk zero four six two.",
    reply: "Squawk zero four six two",
    details: [
      { label: "Squawk", hint: "Four digits", script: "0462", alternatives: ["Zero four six two"], mode: "numeric" },
    ],
    takeaway: "Say all four digits individually. The initial zero is part of the code.",
    question: "How would you verify a code if the beginning of the call was clipped?",
  }),
];

// Only compare complete fields. A matching fragment inside an amendment,
// question or conflicting answer never confirms what the learner heard.
export function compareDetail(detail: Detail, input: string) {
  const value = input.trim().replace(/\s+/g, " ").toLowerCase();
  if (!value) return "Missing";
  const forms = [detail.script, ...(detail.alternatives ?? [])];
  return forms.some(form => form.toLowerCase() === value) ? "Match" : "Review";
}

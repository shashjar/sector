import { spellOut } from "../phonetics";
import { aircraftNames } from "../radioNames";

export type LessonSetup = {
  airplane: string;
  callsign: string;
  ramp: string;
  goals: string;
};

export type ControlId = "throttle" | "mixture" | "flaps" | "radio" | "airspeed" | "altimeter" | "yoke" | "brakes";
export type PatternLeg = "departure" | "crosswind" | "downwind" | "base" | "final" | "go-around";
export const patternDirection = "right" as const;

// Bump these independently when changing the script or its reading list.
// They identify Sector's lesson materials, not editions of FAA publications.
export const lessonRevision = "1";
export const readingListRevision = "1";

// Link to the FAA's search pages because individual chart URLs expire each cycle.
const aeronav = "https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products";
const publications = "https://www.faa.gov/air_traffic/publications";
const handbook = "https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook";

export const lessonSources = {
  sql: { title: "FAA Chart Supplement · search SQL", url: `${aeronav}/dafd/search/` },
  diagram: { title: "FAA airport diagram · search SQL", url: `${aeronav}/dtpp/search/` },
  local: {
    title: "San Carlos · voluntary noise procedures",
    url: "https://flysmcfriendly.com/preferred-flight-procedures-san-carlos-airport/",
  },
  ground: { title: "FAA · Ground operations", url: `${handbook}/03_afh_ch2.pdf` },
  takeoff: { title: "FAA · Takeoffs and climbs", url: `${handbook}/07_afh_ch6.pdf` },
  pattern: { title: "FAA · Traffic patterns", url: `${handbook}/09_afh_ch8.pdf` },
  landing: { title: "FAA · Approaches and landings", url: `${handbook}/10_afh_ch9.pdf` },
  calls: { title: "FAA AIM · Radio calls", url: `${publications}/aim_html/chap4_section_2.html` },
  airport: { title: "FAA AIM · Airport operations", url: `${publications}/aim_html/chap4_section_3.html` },
  sequencing: { title: "FAA ATC · Sequencing", url: `${publications}/atpubs/atc_html/chap3_section_8.html` },
  workload: { title: "FAA · Go-around workload", url: `${publications}/media/atpb_jan_2025.pdf#page=6` },
};

type Source = keyof typeof lessonSources;

export type LessonStep = {
  id: string;
  phase: string;
  title: string;
  scenario: string;
  prompt: string;
  hint: string;
  review: string;
  radio?: { speaker: "Tower" | "Ground" | "Traffic" | "ATIS"; text: string };
  sources: Source[];
} & (
  | { mode: "decide"; control?: never; leg?: never; example?: never }
  | { mode: "point"; control: ControlId; leg?: never; example?: never }
  | { mode: "draw"; leg: PatternLeg; control?: never; example?: never }
  | { mode: "say"; example: string; control?: never; leg?: never }
);

/** AIM 4-2-4. Use the full registration and omit November after a make or model. */
export function spokenCallsign(callsign: string, airplane = ""): string {
  const tail = callsign.replace(/[\s-]/g, "").match(/^N(\d+[a-z]{0,2})$/i);
  if (!tail) return callsign.trim();
  const type = airplane.trim().split(/\s+/, 1)[0].replaceAll("-", "");
  const prefix = aircraftNames(type)[0] ?? "November";
  const name = prefix[0].toUpperCase() + prefix.slice(1).toLowerCase();
  return `${name} ${spellOut(tail[1], true)}`;
}

/**
 * A scripted daytime, tower-open rehearsal in a fixed-wing trainer. Every phase
 * supplies its own starting state so replay never depends on a previous answer.
 * The setup personalizes the script. It cannot determine aircraft procedures,
 * performance, actual taxi routes or the suitability of the flight.
 */
export function buildLesson(setup: LessonSetup): LessonStep[] {
  const airplane = setup.airplane.trim() || "trainer";
  const ramp = setup.ramp.trim() || "transient parking";
  const goals = setup.goals.trim() || "Keep the pattern in sight and the calls brief.";
  const call = spokenCallsign(setup.callsign, setup.airplane);
  const piper = call.endsWith("eight six tango") ? "Piper two four lima" : "Piper eight six tango";
  const transient = /^transient parking$/i.test(ramp);

  return [
    {
      id: "brief", phase: "Briefing", title: "Make a plan", mode: "decide",
      scenario: `San Carlos, midday in good visibility. Tower is open. You and your instructor plan right traffic for runway 30 in a ${airplane}. Your goal is “${goals}”`,
      prompt: "How will you know you met that goal? What would keep you on the ground?",
      hint: "Think about your limits, the airplane and what has changed at the field.",
      review: "Pick one observable skill. Check readiness, weather, NOTAMs, airspace and local noise procedures. Confirm runway margins for a touch-and-go with your instructor and the flight manual. Skip it if in doubt.",
      sources: ["sql", "local", "takeoff"],
    },
    {
      id: "walkaround", phase: "Preflight", title: "At the wing", mode: "decide",
      scenario: `At ${ramp}, the ${airplane} fuel gauges look good. On the walkaround you notice a stain under a tank.`,
      prompt: "What do you do before accepting the airplane?",
      hint: "What could a stain mean? How would you verify the fuel independently?",
      review: "Pause and investigate a possible leak with your instructor and maintenance. Resolve any doubt before flight. Use this aircraft’s checklist to confirm fuel quantity, reserves, grade, quality and secure caps.",
      sources: ["ground"],
    },
    {
      id: "start", phase: "Start", title: "Before the engine turns", mode: "decide",
      scenario: `The instructor confirms all discrepancies resolved and preflight complete at ${ramp}. A person walks toward the propeller.`,
      prompt: "Talk through your stop point, then how you would resume the start.",
      hint: "A shouted warning alone cannot make the area safe.",
      review: "Delay the start until everyone is clear. Secure the airplane against movement, check the propeller and blast areas, call clear and look again. Use this airplane’s start checklist and verify normal engine indications.",
      sources: ["ground"],
    },
    {
      id: "taxi-check", phase: "Taxi", title: "Before you roll", mode: "point", control: "brakes",
      scenario: `Engine checks complete. You’re still parked at ${ramp}, planning the first few feet of taxi.`,
      prompt: "Point to what you’ll test as soon as you start moving.",
      hint: "How will you know you can stop?",
      review: "Verify both brakes respond normally at the first slow roll. Stop safely and resolve any problem before continuing. Keep looking outside and cross-check signs against the route.",
      sources: ["ground"],
    },
    {
      id: "request-taxi", phase: "Taxi", title: "First contact", mode: "say",
      scenario: `Ready to taxi at ${ramp}. You’ve heard the full simulated ATIS. Here’s an excerpt.`,
      radio: { speaker: "ATIS", text: "San Carlos information Bravo. Landing and departing runway tree zero." },
      prompt: "Call Ground for taxi and tell them what you plan to do.",
      hint: "Who you’re calling, full ID, position, request and information code.",
      example: `San Carlos Ground, ${call}, at ${ramp}, request taxi for right closed traffic, with Bravo.`,
      review: "Listen before transmitting. Check the diagram and ask for progressive taxi instructions if the route is unfamiliar. Wait for Ground before entering the movement area.",
      sources: ["calls", "airport", "diagram"],
    },
    transient ? {
      id: "taxi-route", phase: "Taxi", title: "Taxi instructions", mode: "say",
      scenario: "Ground has guided you to the entrance to Lima on the terminal side. You’re stopped.",
      radio: { speaker: "Ground", text: `${call}, runway tree zero, taxi via Lima.` },
      prompt: "Read back the route. Where does your authority to taxi end?",
      hint: "Include the runway and taxiway. Find the runway holding position on your side.",
      example: `Runway tree zero via Lima, ${call}.`,
      review: "Identify Lima and the run-up area on the diagram. Stay short of the runway holding position. A taxi instruction alone never authorizes entering the runway.",
      sources: ["diagram", "airport"],
    } : {
      id: "taxi-route", phase: "Taxi", title: "An unfamiliar route", mode: "say",
      scenario: `You’re stopped at ${ramp}. Ground’s taxi instruction to runway 30 included a turn you can’t identify.`,
      prompt: "What would you say before moving?",
      hint: "Ask for one instruction at a time. Give your position.",
      example: `San Carlos Ground, ${call}, at ${ramp}, request progressive taxi to runway tree zero.`,
      review: "Stop if unsure. Resolve the route with Ground, match it to the diagram and read back all runway hold instructions. Never infer a crossing clearance.",
      sources: ["diagram", "airport"],
    },
    {
      id: "run-up", phase: "Run-up", title: "An interruption", mode: "decide",
      scenario: "In the runway 30 run-up area, a radio call interrupts your engine checks. You’ve lost your place.",
      prompt: "How do you recover and decide whether you’re ready?",
      hint: "Think about the space behind you, checklist position and normal indications.",
      review: "Stay stopped with the blast area clear. Resume the aircraft checklist at a known point. Verify normal engine indications and free, correct control movement. Brief a rejected takeoff, engine failure and who flies.",
      sources: ["ground", "takeoff"],
    },
    {
      id: "tower-handoff", phase: "Departure", title: "Change frequency", mode: "point", control: "radio",
      scenario: "Run-up and before-takeoff checks are complete. You’re holding short of runway 30.",
      radio: { speaker: "Ground", text: `${call}, contact San Carlos Tower one one niner point zero.` },
      prompt: "After acknowledging, point to where you’d select and verify the new frequency.",
      hint: "Check the active channel and which transmitter is selected.",
      review: "Verify Tower on the active radio and listen before calling. Remain behind the holding position until you have explicit authorization to enter.",
      sources: ["calls", "diagram"],
    },
    {
      id: "ready", phase: "Departure", title: "Holding short", mode: "say",
      scenario: "You’re ready at the full length of runway 30. Tower is on the active radio. Your instructor has approved a first touch-and-go for this exercise.",
      prompt: "Make your initial call to Tower.",
      hint: "Use your full ID, position, readiness and intentions.",
      example: `San Carlos Tower, ${call}, holding short runway tree zero, ready for departure, request right closed traffic, touch-and-go.`,
      review: "Use the full callsign on first contact. Request the pattern direction and type of practice. Wait for the clearance and verify it’s for you.",
      sources: ["calls", "airport"],
    },
    {
      id: "takeoff-clearance", phase: "Departure", title: "Listen for your ID", mode: "say",
      scenario: "You’re still holding short. The runway and approach look clear.",
      radio: { speaker: "Tower", text: `${call}, make right traffic, runway tree zero, cleared for takeoff.` },
      prompt: "Read back the clearance. What do you verify before rolling?",
      hint: "Which runway, which operation, which direction?",
      example: `Runway tree zero, cleared for takeoff, right traffic, ${call}.`,
      review: "Confirm the runway using markings, signs and alignment. Recheck final and the runway, traffic and readiness. Fly the aircraft’s briefed takeoff procedure.",
      sources: ["takeoff", "airport"],
    },
    {
      id: "takeoff-roll", phase: "Departure", title: "On the roll", mode: "point", control: "airspeed",
      scenario: "Cleared for takeoff on runway 30. You’re accelerating and checking direction, engine indications and runway remaining.",
      prompt: "Point to the instrument you’d cross-check for increasing speed through the air.",
      hint: "Groundspeed can differ in wind.",
      review: "Check for a responsive airspeed indication alongside normal acceleration and engine indications. Use the aircraft’s approved speeds and your briefed rejection criteria.",
      sources: ["takeoff"],
    },
    {
      id: "crosswind", phase: "Circuit 1", title: "Climbing out", mode: "draw", leg: "crosswind",
      scenario: "Climbing from runway 30 in right traffic, you’re past the departure end and the diamond-shaped waterway. Your instructor confirms it’s safe to turn.",
      prompt: "Draw the next leg from the departure track.",
      hint: "Which way is the first turn? Think about your track over the ground.",
      review: "Scan before turning right onto crosswind, roughly perpendicular to the runway. San Carlos noise guidance references the diamond-shaped waterway. Follow Tower and account for traffic, wind and obstacles.",
      sources: ["sql", "local", "pattern"],
    },
    {
      id: "downwind", phase: "Circuit 1", title: "Crosswind", mode: "draw", leg: "downwind",
      scenario: "You’re on right crosswind for runway 30 at pattern altitude. You have room to turn and see no conflict.",
      prompt: "Draw the next leg. Where should you see the runway?",
      hint: "Fly parallel to the runway in the opposite direction to landing.",
      review: "Turn right onto downwind with the runway on your right. Maintain spacing and scan for arrivals. Complete the appropriate prelanding checks.",
      sources: ["pattern", "ground"],
    },
    {
      id: "touch-clearance", phase: "Circuit 1", title: "Midfield", mode: "say",
      scenario: "You’re on right downwind. The instructor has confirmed runway performance margins and briefed the touch-and-go.",
      radio: { speaker: "Tower", text: `${call}, runway tree zero, cleared touch-and-go, make right traffic.` },
      prompt: "Read back what you’re cleared to do.",
      hint: "Name the operation and the direction for the next circuit.",
      example: `Runway tree zero, cleared touch-and-go, right traffic, ${call}.`,
      review: "A touch-and-go includes another departure. Confirm who will fly and who will handle configuration changes. If the plan is unsafe, speak up and go around.",
      sources: ["sequencing", "landing"],
    },
    {
      id: "base", phase: "Circuit 1", title: "Past the threshold", mode: "draw", leg: "base",
      scenario: "On right downwind for runway 30, the threshold is behind your right shoulder. Spacing and the wind favor turning now.",
      prompt: "Sketch the next leg and describe your traffic check.",
      hint: "Look along final, including beyond the pattern.",
      review: "Scan for traffic on final and ahead, then turn right onto base toward the extended centerline. Plan the next turn early enough to avoid overshooting.",
      sources: ["pattern", "landing"],
    },
    {
      id: "touch-and-go", phase: "Circuit 1", title: "First final", mode: "decide",
      scenario: "After the right turn to final, you’re cleared for a touch-and-go on runway 30. The approach is stable and the runway is clear.",
      prompt: "Brief the landing and transition back to flight. What would change the plan?",
      hint: "Think about touchdown point, directional control and runway remaining.",
      review: "Confirm a stable approach and a safe touchdown zone. Go around early if either is in doubt. For this exercise, touchdown is on target and your instructor manages the briefed transition using the aircraft procedure.",
      sources: ["landing", "takeoff"],
    },
    {
      id: "sequence", phase: "Circuit 2", title: "Traffic ahead", mode: "say",
      scenario: "After the touch-and-go you’ve returned to right downwind for runway 30. You positively identify a Piper on final. You want a full stop.",
      radio: { speaker: "Tower", text: `${call}, number two, follow the Piper on final.` },
      prompt: "Reply to Tower and state your intentions.",
      hint: "Report only traffic you actually see. What clearance is still missing?",
      example: `Piper in sight, number two, will follow, request full stop, ${call}.`,
      review: "Keep the Piper in sight and allow spacing. Report lost traffic immediately. Being number two does not clear you to land.",
      sources: ["sequencing", "airport"],
    },
    {
      id: "runway-conflict", phase: "Circuit 2", title: "Short final", mode: "decide",
      scenario: "On short final for runway 30, Tower has told you to continue. The Piper has stopped on the runway directly ahead. There’s no safe landing space.",
      radio: { speaker: "Traffic", text: `San Carlos Tower, ${piper}, stopped on the runway, missed the turnoff. Request directions.` },
      prompt: "What do you do right now? Talk through your first priorities.",
      hint: "You can discontinue an approach without waiting for a radio instruction.",
      review: "Go around immediately. Fly the aircraft’s go-around procedure for power, pitch, airspeed and configuration. Avoid the traffic and obstacles. Keep listening to Tower and transmit when workload permits.",
      sources: ["landing", "workload"],
    },
    {
      id: "go-around-call", phase: "Circuit 2", title: "In the climb", mode: "say",
      scenario: "You’ve begun the go-around from runway 30. The airplane is under control, the Piper remains stopped and you have time to transmit.",
      prompt: "Tell Tower what you’re doing.",
      hint: "Keep it short. The controller needs your ID and action.",
      example: `San Carlos Tower, ${call}, going around runway tree zero, traffic on the runway.`,
      review: "Fly first. Advise Tower as soon as practical and listen for instructions. If unable to comply safely, say so.",
      sources: ["workload", "calls"],
    },
    {
      id: "rejoin", phase: "Rejoin", title: "Back into the pattern", mode: "draw", leg: "crosswind",
      scenario: "After the go-around on runway 30, you’re safely climbing clear of the Piper. Tower has traffic in sight and you have room to rejoin.",
      radio: { speaker: "Tower", text: `${call}, make right traffic, report midfield downwind.` },
      prompt: "After acknowledging, sketch your first turn when safe. Where will you report?",
      hint: "Start with the climb path. Which side did Tower assign?",
      review: "Maintain a safe climb and lookout. When clear and at the briefed turn point, join right crosswind, then right downwind. Report midfield as instructed. Check runway status again.",
      sources: ["pattern", "sql"],
    },
    {
      id: "report", phase: "Rejoin", title: "Midfield again", mode: "say",
      scenario: "Tower requested a midfield report. You’re midfield on right downwind for runway 30. The Piper has followed Tower’s directions and exited.",
      prompt: "Make the requested report and tell Tower what you want.",
      hint: "Include position, runway and landing intentions.",
      example: `San Carlos Tower, ${call}, midfield right downwind runway tree zero, request full stop.`,
      review: "Recheck traffic and spacing. Complete the prelanding checks again. You still need a landing clearance.",
      sources: ["calls", "airport"],
    },
    {
      id: "land-clearance", phase: "Landing", title: "Another approach", mode: "say",
      scenario: "On right downwind after a go-around, you’ve confirmed the Piper is clear. You’re ready for a full stop.",
      radio: { speaker: "Tower", text: `${call}, runway tree zero, cleared to land.` },
      prompt: "Read back the new clearance.",
      hint: "Confirm runway, operation and your ID.",
      example: `Runway tree zero, cleared to land, ${call}.`,
      review: "Verify the clearance is yours. Keep checking runway occupancy and traffic. You can still go around if conditions change.",
      sources: ["airport", "landing"],
    },
    {
      id: "final", phase: "Landing", title: "On right base", mode: "draw", leg: "final",
      scenario: "Cleared to land on runway 30, you’re on right base with the runway in sight and no conflicting traffic.",
      prompt: "Draw the next leg. What if the wind carries you through the centerline?",
      hint: "Consider the risk of trying to force a tight turn close to the ground.",
      review: "Turn right to align with the extended centerline. Keep the turn coordinated. Go around if a safe, stable approach is in doubt. Never force alignment with a skid.",
      sources: ["pattern", "landing"],
    },
    {
      id: "rollout", phase: "Landing", title: "Touchdown", mode: "decide",
      scenario: "Cleared to land on the second full-stop attempt, you make a stable approach to a clear runway 30. You’ve touched down and the first exit is approaching quickly.",
      prompt: "Talk through the rollout. When do you turn off and run the after-landing checks?",
      hint: "Separate controlling the airplane, leaving the runway and doing cockpit tasks.",
      review: "Maintain directional control and slow safely. Use a safe exit as instructed, advising Tower if unable. Taxi fully beyond the holding markings, hold unless directed further, and run the checklist when clear and stopped.",
      sources: ["airport", "ground"],
    },
    {
      id: "taxi-back", phase: "Taxi back", title: "Clear of the runway", mode: "say",
      scenario: `You’re stopped completely beyond the runway 30 holding markings at Bravo. You want to return to ${ramp}.`,
      radio: { speaker: "Tower", text: `${call}, contact Ground.` },
      prompt: "Acknowledge the handoff, then make your first call on Ground.",
      hint: "Give your position and parking destination. Ask for help if you need it.",
      example: `Over to Ground, ${call}.\nSan Carlos Ground, ${call}, clear of runway tree zero at Bravo, request taxi to ${ramp}.`,
      review: "Change frequency as directed, verify it and listen. Confirm the taxi route and any hold instructions with Ground before proceeding. Request progressive taxi if uncertain.",
      sources: ["airport", "diagram"],
    },
    {
      id: "secure", phase: "Shutdown", title: "Back at the ramp", mode: "decide",
      scenario: `You’ve followed Ground’s route and parked the ${airplane} at ${ramp}. Your goal was “${goals}”`,
      prompt: "How do you finish the flight? Name one moment you’d discuss with your instructor.",
      hint: "Think about shutdown, securing the airplane, discrepancies and your original goal.",
      review: "Use the aircraft’s shutdown and securing checklist. Confirm the propeller has stopped, inspect the airplane after flight and report discrepancies. Compare your decisions with your goal and save one question.",
      sources: ["ground"],
    },
  ];
}

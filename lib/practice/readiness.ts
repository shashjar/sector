import { citation, missing, reviewProfile, type Profile } from "./aircraftProfile";

export const roles = {
  dual: "With an instructor",
  solo: "Student solo",
  pic: "Pilot in command",
  passengers: "Pilot in command with passengers",
  unsure: "Role undecided",
} as const;
export const rules = { visual: "VFR", instrument: "IFR", unsure: "Rules undecided" } as const;
export const times = { day: "Day", night: "Night", both: "Day into night", unsure: "Time undecided" } as const;

export interface StudyAircraft {
  name: string;
  checklist: string;
  equipment: string[];
  flags: number;
}

// Keep only the study context. Never turn a saved equipment name into a claim
// about installation, functionality or a real discrepancy.
export function studyAircraft(profile: Profile): StudyAircraft {
  const { aircraft, entries, sources } = profile;
  const equipment = entries.filter(item => item.category === "equipment" && !missing(item.label));
  return {
    name: [aircraft.identifier.trim(), aircraft.model.trim()].filter(Boolean).join(" · "),
    checklist: missing(sources[0].title) ? "" : citation(sources[0]),
    equipment: [...new Set(equipment.map(item => item.label.trim()))],
    flags: reviewProfile(profile).length,
  };
}

export interface Plan {
  saved: StudyAircraft | null;
  aircraft: string;
  flight: string;
  role: keyof typeof roles;
  rules: keyof typeof rules;
  time: keyof typeof times;
  conditions: string;
  equipment: string;
}

export function blankPlan(): Plan {
  return {
    saved: null, aircraft: "", flight: "", role: "unsure", rules: "unsure",
    time: "unsure", conditions: "", equipment: "",
  };
}

export function aircraftName(plan: Plan) {
  return plan.saved?.name || plan.aircraft.trim();
}

export function planGaps(plan: Plan) {
  const result: string[] = [];
  if (missing(aircraftName(plan))) result.push("an airplane");
  if (missing(plan.flight)) result.push("a route or lesson");
  return result;
}

function section(code: string, subpart: string) {
  const part = code.split(".")[0];
  const chapter = part === "61" ? "D" : "F";
  return {
    title: `14 CFR § ${code}`,
    href: `https://www.ecfr.gov/current/title-14/chapter-I/subchapter-${chapter}/part-${part}/subpart-${subpart}/section-${code}`,
  };
}

// U.S. airplane study prompts. These are pointers into the complete rules,
// not a representation of all their conditions, alternatives or exceptions.
const refs = {
  fitness: {
    title: "FAA AIM · 8-1-1",
    href: "https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap8_section_1.html",
  },
  certificates: section("61.3", "A"), health: section("61.53", "A"),
  review: section("61.56", "A"), recent: section("61.57", "A"),
  solo: section("61.87", "C"), limits: section("61.89", "C"), crossCountry: section("61.93", "C"),
  responsibility: section("91.7", "A"), manual: section("91.9", "A"),
  preflight: section("91.103", "B"), documents: section("91.203", "C"),
  equipment: section("91.205", "C"), discrepancy: section("91.213", "C"),
  inspections: section("91.409", "E"), altimeter: section("91.411", "E"),
  transponder: section("91.413", "E"), records: section("91.417", "E"),
};

interface Choice {
  label: string;
  gap?: string;
}

export interface Question {
  id: "pilot" | "fitness" | "documents" | "inspections" | "equipment" | "discrepancy";
  topic: string;
  prompt: string;
  choices: [Choice, Choice, Choice];
  review: string;
  followUp: string;
  sources: (typeof refs)[keyof typeof refs][];
}

export function questions(plan: Plan): Question[] {
  const aircraft = aircraftName(plan);
  const flight = plan.flight.trim();
  const solo = plan.role === "solo";
  const passengers = plan.role === "passengers";
  const ifr = plan.rules === "instrument";
  const dark = plan.time === "night" || plan.time === "both";
  const timing = {
    day: "a daytime flight", night: "a night flight", both: "a flight extending into darkness", unsure: "a flight with timing still undecided",
  }[plan.time];
  const checklist = plan.saved?.checklist;
  const item = plan.equipment.trim();
  const exercise = item ? `“${item}” fails` : "an installed instrument fails";
  const scope = plan.rules === "unsure" ? "with the intended flight rules still open" : `under ${rules[plan.rules]}`;

  return [
    {
      id: "pilot", topic: "Pilot qualifications",
      prompt: solo
        ? `For the proposed student solo in ${aircraft}, what evidence would you discuss with your instructor before assuming the plan is allowed?`
        : `For “${flight}”, how would you establish who can act as pilot in command of ${aircraft}?`,
      choices: [
        { label: "Check the reservation and the school’s checkout list.", gap: "A booking and school checkout leave the pilot’s privileges and limitations unresolved." },
        { label: solo ? "Match the student’s documents, training and endorsements to the exact flight."
          : "Identify the pilot’s role and match qualifications, records and limits to the operation." },
        { label: "Review the last flight in a similar airplane.", gap: "A recent flight in a similar airplane leaves the role, privileges and applicability unclear." },
      ],
      review: solo
        ? `Look up student limitations and the make-and-model solo endorsement. Check route-specific training and authorizations.${dark ? " Revisit night solo training and endorsements." : ""}${ifr ? " Compare this proposed student solo under IFR with § 61.3(e). Review the conflict in privileges with your instructor." : ""}`
        : `Identify who would act as pilot in command. Check applicable certificates, ratings, identification, medical qualifications, flight review and recent experience.${passengers ? " Consider passenger-carrying experience and the exact time window." : ""}${ifr ? " Include instrument privileges and currency." : ""}`,
      followUp: solo ? `What could change the endorsement requirements for “${flight}”?`
        : `What would you verify for ${timing} ${scope}? What remains uncertain?`,
      sources: solo ? [refs.certificates, refs.solo, refs.limits, refs.crossCountry] : [refs.certificates, refs.review, refs.recent],
    },
    {
      id: "fitness", topic: "Personal readiness",
      prompt: `The departure time is slipping. Which check best addresses your own readiness for “${flight}”?`,
      choices: [
        { label: "Review the date of the last medical examination.", gap: "A prior examination cannot establish how you are functioning today." },
        { label: "Ask how other pilots felt on this route today.", gap: "Other pilots’ experiences cannot assess your own condition or pressures." },
        { label: "Assess current fitness, the workload ahead and pressure to continue." },
      ],
      review: "Consider illness, medication, stress, alcohol, fatigue and emotions. Separate current fitness from paperwork. Bring medical uncertainties to an aviation medical examiner.",
      followUp: plan.conditions.trim()
        ? `In your scenario, “${plan.conditions.trim()}”, what pressure might change your judgment? What would make you pause?`
        : "What conditions are still unknown? How could a time commitment bias your assessment?",
      sources: [refs.fitness, refs.health, refs.preflight],
    },
    {
      id: "documents", topic: "Aircraft documents",
      prompt: `You find two similar document folders. Which check best connects the right documents to ${aircraft}?`,
      choices: [
        { label: "Match the aircraft identity and configuration to certificates and applicable approved material." },
        { label: "Pick the latest revision for this model family.", gap: "A newer edition may apply to a different serial number or configuration." },
        { label: "Compare the school checklist with the panel layout.", gap: "A familiar layout cannot establish certificate status or the applicable limitations." },
      ],
      review: "Locate the airworthiness and registration evidence. Check certificate display, operating limitations, applicable approved manual material, supplements, markings and placards for this airplane.",
      followUp: checklist
        ? `Your profile mentions “${checklist}”. How would you verify its applicability and resolve a mismatch with the aircraft documents?`
        : "Which aircraft-specific source would you check if a school checklist and the approved material differed?",
      sources: [refs.documents, refs.manual],
    },
    {
      id: "inspections", topic: "Inspection records",
      prompt: `The booking system shows a recent service date for ${aircraft}. What evidence would you look for behind that date?`,
      choices: [
        { label: "The last pilot’s report that everything worked.", gap: "Normal operation on one flight says little about inspection status or recurring actions." },
        { label: "A receipt for the most recent maintenance visit.", gap: "A receipt alone doesn’t identify the inspection program, signoff or what is due next." },
        { label: "The inspection program, signed records and status of applicable airworthiness directives." },
      ],
      review: "Match the records to the airplane. Check dates, time in service, approval for return to service and recurring directives. Determine whether annual, 100-hour or other inspection provisions apply.",
      followUp: plan.role === "dual"
        ? "Why could who supplies the airplane and whether instruction is for hire matter under § 91.409(b)?"
        : `What could come due during “${flight}”? Who could resolve a missing or ambiguous maintenance entry?`,
      sources: [refs.inspections, refs.records, refs.responsibility],
    },
    {
      id: "equipment", topic: "Flight equipment",
      prompt: `You’re planning ${timing} ${scope}. Which evidence would you check for the equipment in ${aircraft}?`,
      choices: [
        { label: "Check whether the equipment appears in a panel photo.", gap: "A picture cannot establish what is required, functional or current." },
        { label: "Compare the intended operation, route and timing with the aircraft documents, rules and test records." },
        { label: "Use the equipment list for the previous lesson.", gap: "Another lesson may have involved different rules, airspace or conditions." },
      ],
      review: `Check the scope of § 91.205 and the relevant day, night and instrument provisions. Review other applicable rules and equipment tests.${ifr ? " For IFR in controlled airspace, investigate altimeter and altitude-reporting system checks." : ""}`,
      followUp: dark ? "Which additional lighting and equipment questions would you raise for the night portion?"
        : "What would you reconsider if the return moved into darkness or the route changed?",
      sources: [refs.equipment, refs.transponder, ...(ifr ? [refs.altimeter] : []), refs.preflight],
    },
    {
      id: "discrepancy", topic: "Equipment discrepancy",
      prompt: `Imagine ${exercise} a preflight check. What would best frame the discussion with your instructor and maintenance?`,
      choices: [
        { label: "Describe the fault and establish which rules, approved documents and qualified assessments apply." },
        { label: "Check whether someone has already attached a placard.", gap: "A placard alone cannot establish that the applicable conditions have been met." },
        { label: "Ask whether the intended lesson normally uses this item.", gap: "Planned use alone misses certification, operating requirements and hazards." },
      ],
      review: "Resolve the discrepancy with qualified help. Investigate the applicable minimum equipment list and authorization, or whether another provision applies. Check certification, equipment lists, operating rules, directives, hazards and maintenance documentation.",
      followUp: `What remains unresolved for “${flight}”? Who can assess the hazard and document any required work?`,
      sources: [refs.discrepancy, refs.equipment, refs.responsibility],
    },
  ];
}

export function options(question: Question, round: number) {
  const offset = round % question.choices.length;
  return [...question.choices.slice(offset), ...question.choices.slice(0, offset)];
}

export interface Response {
  choice: Choice | null;
  revisit: boolean;
  note: string;
}

export type Responses = Partial<Record<Question["id"], Response>>;

export function needsReview(response?: Response) {
  return !response?.choice || !!response.choice.gap || response.revisit;
}

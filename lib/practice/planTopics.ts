// A small, deliberately explicit single-engine land study index. The task and
// PDF page numbers are for FAA-S-ACS-6C, not an instructor's completion rubric.
const manuals = "https://www.faa.gov/regulations_policies/handbooks_manuals/aviation";
export const publications = {
  afh: { name: "Airplane Flying Handbook (AFH)", edition: "FAA-H-8083-3C", url: manuals + "/airplane_handbook" },
  phak: { name: "Pilot’s Handbook of Aeronautical Knowledge (PHAK)", edition: "FAA-H-8083-25C", url: manuals + "/phak" },
  acs: { name: "Private Pilot Airplane ACS", edition: "FAA-S-ACS-6C", url: "https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf" },
};

const preparation = {
  5: "Review the aerodynamic cues and discuss clearing checks with your instructor.",
  11: "Find the relevant performance charts and limitations in the airplane manual.",
  14: "Review the current airport diagram and local procedures with your instructor.",
};

const phakChapters = {
  5: "chapter-5-aerodynamics-flight",
  11: "chapter-11-aircraft-performance",
  14: "chapter-14-airport-operations",
};

function topic(name: string, match: RegExp, afh: number | number[], phak: keyof typeof preparation, task: string, page: number, mistake: string) {
  return { name, match, afh: [afh].flat(), phak, task, page, mistake };
}

export const studyTopics = [
  topic("Short-field takeoff", /\bshort[ -]field take[ -]?offs?\b/i, 6, 11, "IV.E", 31,
    "Lifting off too early or overlooking obstacles."),
  topic("Short-field landing", /\bshort[ -]field (?:approach(?:es)? and )?landings?\b/i, 9, 11, "IV.F", 32,
    "Continuing an unstable approach to reach a touchdown point."),
  topic("Soft-field takeoff", /\bsoft[ -]field take[ -]?offs?\b/i, 6, 11, "IV.C", 28,
    "Overlooking the pitch change when leaving ground effect."),
  topic("Soft-field landing", /\bsoft[ -]field (?:approach(?:es)? and )?landings?\b/i, 9, 11, "IV.D", 30,
    "Ignoring the surface condition when choosing a touchdown point."),
  topic("Normal takeoff", /\bnormal take[ -]?offs?\b/i, 6, 11, "IV.A", 26,
    "Losing runway alignment during the takeoff roll."),
  topic("Normal landing", /\bnormal (?:approach(?:es)? and )?landings?\b/i, 9, 11, "IV.B", 27,
    "Allowing airspeed to wander on final approach."),
  topic("Go-around", /\b(?:go[ -]?arounds?|rejected landings?)\b/i, 9, 11, "IV.N", 42,
    "Delaying the decision to discontinue an approach."),
  topic("Crosswind review", /\b(?:cross[ -]?winds?|x[ -]?winds?)\b(?! (?:leg|turn)\b)/i, [6, 9], 11, "IV.A / B", 26,
    "Missing sideways drift or a change in runway alignment."),
  topic("Traffic pattern", /\b(?:(?:traffic|airport) patterns?|pattern (?:work|entries|entry)|closed traffic)\b/i, 8, 14, "III.B", 24,
    "Losing track of spacing while watching the runway."),
  topic("Taxi", /\b(?:taxi(?:ing)?|hold[ -]short|runway incursions?)\b/i, 2, 14, "II.D", 21,
    "Expecting the usual route and missing a changed instruction."),
  topic("Radio calls", /\b(?:radio (?:calls?|work|communications?)|read[ -]?backs?|ATC (?:calls?|communications?))\b/i, 8, 14, "III.A", 24,
    "Using unclear wording or missing an acknowledgement."),
  topic("Steep turns", /\bsteep turns?\b/i, 10, 5, "V.A", 44,
    "Fixating on bank angle and missing an altitude change."),
  topic("Ground reference", /\b(?:ground reference man(?:eu|oeu)vers?|rectangular courses?|s[ -]turns?|turns? around a point)\b/i, 7, 5, "V.B", 44,
    "Watching the ground track so closely that the traffic scan suffers."),
  topic("Slow flight", /\bslow[ -]flight\b/i, 5, 5, "VII.A", 50,
    "Letting coordination slip or missing a stall warning."),
  topic("Power-off stalls", /\bpower[ -]off stalls?\b/i, 5, 5, "VII.B", 50,
    "Missing early stall cues in the approach configuration."),
  topic("Power-on stalls", /\bpower[ -]on stalls?\b/i, 5, 5, "VII.C", 52,
    "Overlooking coordination while concentrating on pitch."),
];

export type StudyTopic = typeof studyTopics[number];

export function topicSources(item: StudyTopic) {
  const chapters = item.afh.map((chapter) => {
    const file = String(chapter + 1).padStart(2, "0") + "_afh_ch" + chapter + ".pdf";
    return { label: "AFH " + chapter, url: "https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/" + file };
  });
  return [
    ...chapters,
    { label: "PHAK " + item.phak, url: "https://www.faa.gov/regulationspolicies/handbooksmanuals/aviation/phak/" + phakChapters[item.phak] },
    { label: "ACS " + item.task, url: publications.acs.url + "#page=" + item.page },
  ];
}

const unique = <T>(items: T[]) => [...new Set(items)];
export function studySuggestions(items: StudyTopic[]) {
  const afhs = unique(items.flatMap((item) => item.afh)).sort((a, b) => a - b);
  const phaks = unique(items.map((item) => item.phak)).sort((a, b) => a - b);
  return {
    prerequisites: phaks.map((chapter) => preparation[chapter]).join("\n"),
    reading: items.length ? [
      "AFH · Ch. " + afhs.join(", "),
      "PHAK · Ch. " + phaks.join(", "),
      "Private pilot ACS · " + items.map((item) => item.task).join(", "),
    ].join("\n") : "",
    mistakes: items.map((item) => item.mistake).join("\n"),
  };
}

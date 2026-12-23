import { spellOut } from "../phonetics";

// Three independent snapshots of the same fictional field. Keep each spoken
// phrase beside the shorthand a student might write on a kneeboard.
export const fields = {
  code: "Information",
  time: "Time · UTC",
  wind: "Wind · kt",
  visibility: "Visibility · sm",
  sky: "Sky · ft",
  temperature: "Temp / dew · °C",
  altimeter: "Altimeter · inHg",
  runway: "Approach / runway",
  notice: "Airport notice",
};

export type Field = keyof typeof fields;
export type Notes = Partial<Record<Field, string>>;
export const order = Object.keys(fields) as Field[];

type Report = {
  code: string;
  time: string;
  wind: [heading: string, speed: number, gust?: number];
  visibility: number;
  sky: [copy: string, spoken: string];
  temperature: [temperature: string, dew: string];
  altimeter: string;
  runway: [copy: string, spoken: string];
  notice: string;
  discuss: string;
};

export const reports: Report[] = [
  {
    code: "Echo", time: "1653", wind: ["270", 8], visibility: 10,
    sky: ["Scattered 3,500", "Three thousand five hundred scattered"],
    temperature: ["18", "12"], altimeter: "30.02",
    runway: ["Visual 27", "Visual approach runway two seven in use"],
    notice: "Taxiway Charlie closed.",
    discuss: "Which item would you mark on the airport diagram before asking for taxi?",
  },
  {
    code: "Foxtrot", time: "1753", wind: ["250", 12, 19], visibility: 8,
    sky: ["Broken 4,000", "Ceiling four thousand broken"],
    temperature: ["21", "13"], altimeter: "29.92",
    runway: ["ILS 27", "I L S runway two seven approach in use"],
    notice: "Bird activity near the departure end of runway two seven.",
    discuss: "What did you write for the gust? What would you ask your instructor about the wind and bird activity?",
  },
  {
    code: "Golf", time: "1853", wind: ["080", 7], visibility: 10,
    sky: ["Few 2,500", "Two thousand five hundred few"],
    temperature: ["22", "14"], altimeter: "29.97",
    runway: ["Visual 9", "Visual approach runway niner in use"],
    notice: "Taxiway Bravo closed between Alpha and Delta.",
    discuss: "How would you check for a runway change if you had copied an earlier report?",
  },
];

const spell = (value: string) => spellOut(value, true);

export function broadcast(report: Report) {
  const { code, time, wind: [direction, speed, gust], visibility, sky, temperature: [temp, dew], altimeter, runway, notice } = report;
  const phrase: Record<Field, string> = {
    code: `Juniper Field information ${code}.`,
    time: `${spell(time)} zulu.`,
    wind: `Wind ${spell(direction)} at ${spell(String(speed))}${gust ? " gust " + spell(String(gust)) : ""}.`,
    visibility: `Visibility ${spell(String(visibility))}.`,
    sky: sky[1] + ".",
    temperature: `Temperature ${spell(temp)}. Dew point ${spell(dew)}.`,
    altimeter: `Altimeter ${spell(altimeter.replace(".", ""))}.`,
    runway: runway[1] + ".",
    notice,
  };
  const reference: Record<Field, string> = {
    code,
    time: time + "Z",
    wind: `${direction}° at ${speed}${gust ? " gust " + gust : ""} kt`,
    visibility: visibility + " sm",
    sky: sky[0] + " ft",
    temperature: temp + " / " + dew + " °C",
    altimeter: altimeter + " inHg",
    runway: runway[0],
    notice,
  };
  return {
    phrase,
    lines: [...order.map(key => phrase[key]), `Advise on initial contact you have information ${code}.`],
    reference,
    call: `Juniper Ground, Cessna Seven Two Four Lima Sierra, north ramp, request taxi for a west departure, information ${code} received.`,
  };
}

// Compare only tightly specified values. Leave shorthand, omissions within
// free text and the full radio call to the learner and their instructor.
export function checkCopy(key: Field, input: string, report: Report) {
  const value = input.trim().toUpperCase();
  if (!value) return "Blank";
  switch (key) {
    case "code": {
      const word = report.code.toUpperCase();
      return [word, word[0]].includes(value.replace(/^INFORMATION\s+/, "")) ? "Matches" : "Check code";
    }
    case "time":
      return value.replace(/\s*(UTC|Z)$/, "").replace(/^(\d\d):(\d\d)$/, "$1$2") === report.time ? "Matches" : "Check time";
    case "altimeter": {
      // Four digits alone are radio shorthand. An explicit unit needs the decimal.
      const shorthand = report.altimeter.replace(".", "");
      return value === shorthand || value.replace(/\s*INHG$/, "") === report.altimeter ? "Matches" : "Check setting";
    }
    default:
      return "Compare";
  }
}

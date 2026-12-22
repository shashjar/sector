// All numbers and identifiers in the exercise are fictional assignments.
// Keep this trainer independent of the receiver, weather and navigation data.
export const comIds = [1, 2] as const;
export type Com = typeof comIds[number];
export type Radio = { active: number; standby: string };
export const modes = {
  STBY: "No replies",
  ON: "Code only",
  ALT: "Code and pressure altitude",
};
export type Mode = keyof typeof modes;
export interface Transponder {
  code: string;
  mode: Mode;
  pending: string;
}

export interface Audio {
  mic: Com;
  monitor: Record<Com, boolean>;
  volume: number;
}

export const waypointLimit = 8;
export const shortcuts = ["HOME", "LAKE", "RIDGE", "FIELD"];
export interface GPS {
  loaded: string[];
  draft: string[];
  entry: string;
  before: number | null;
}

export interface Panel {
  com: Record<Com, Radio>;
  audio: Audio;
  xpdr: Transponder;
  gps: GPS;
}

export function freshPanel(): Panel {
  return {
    com: {
      1: { active: 121700, standby: "121.400" },
      2: { active: 119850, standby: "124.600" },
    },
    audio: { mic: 2, monitor: { 1: false, 2: false }, volume: 35 },
    xpdr: { code: "1200", mode: "STBY", pending: "" },
    gps: { loaded: [], draft: [], entry: "", before: null },
  };
}

// Store active channels as integer kHz. A partial or invalid standby entry
// can never be swapped into active, nor rounded to the nearest channel.
export const mhz = (channel: number) => (channel / 1000).toFixed(3);

export function parseChannel(value: string) {
  const match = /^(\d{3})(?:\.(\d{1,3})|(\d{3}))?$/.exec(value.trim());
  if (!match) return null;
  const channel = Number(match[1] + (match[2] ?? match[3] ?? "").padEnd(3, "0"));
  return channel >= 118000 && channel <= 136975 && channel % 25 === 0 ? channel : null;
}

export function swap(radio: Radio): Radio {
  const next = parseChannel(radio.standby);
  return next === null ? radio : { active: next, standby: mhz(radio.active) };
}

export function tune(radio: Radio, dial: "MHz" | "kHz", direction: -1 | 1): Radio {
  const channel = parseChannel(radio.standby);
  if (channel === null) return radio;
  // Independent dials. The fine control wraps within the selected MHz.
  const whole = Math.floor(channel / 1000);
  const fraction = channel % 1000;
  const next = dial === "MHz"
    ? (118 + (whole - 118 + direction + 19) % 19) * 1000 + fraction
    : whole * 1000 + (fraction + 1000 + direction * 25) % 1000;
  return { ...radio, standby: mhz(next) };
}

export function receivers(audio: Audio) {
  return comIds.filter((id) => id === audio.mic || audio.monitor[id]);
}

export function enterCode(xpdr: Transponder, key: string): Transponder {
  if (key === "cancel") return { ...xpdr, pending: "" };
  if (key === "clear") return { ...xpdr, pending: xpdr.pending.slice(0, -1) };
  if (!/^[0-7]$/.test(key)) return xpdr;
  const pending = xpdr.pending + key;
  return pending.length === 4 ? { ...xpdr, code: pending, pending: "" } : { ...xpdr, pending };
}

// FAA AIM 4-1-20. Call attention to special selections even in this simulator.
export const specialCode = (code: string) => /^(?:7500|7[67][0-7]{2})$/.test(code);

export const waypoint = (raw: string) => /^[a-zA-Z][a-zA-Z0-9]{1,5}$/.test(raw.trim()) ? raw.trim().toUpperCase() : null;

export function insert(gps: GPS, raw: string): GPS {
  const id = waypoint(raw);
  const index = gps.before ?? gps.draft.length;
  if (!id || gps.draft.length >= waypointLimit || index < 0 || index > gps.draft.length) return gps;
  return {
    ...gps, entry: "", before: null,
    draft: [...gps.draft.slice(0, index), id, ...gps.draft.slice(index)],
  };
}

export function changeOrder(gps: GPS, index: number, move: -1 | 1 | "remove"): GPS {
  const draft = [...gps.draft];
  if (!draft[index]) return gps;
  if (move === "remove") draft.splice(index, 1);
  else {
    if (!draft[index + move]) return gps;
    [draft[index], draft[index + move]] = [draft[index + move], draft[index]];
  }
  return { ...gps, draft, before: null };
}

export function sameRoute(left: string[], right: string[]) {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

export function gpsIssue(gps: GPS) {
  if (gps.entry.trim()) return waypoint(gps.entry) ? "Add or clear the typed waypoint first." : "Use 2–6 letters or digits, starting with a letter.";
  if (gps.draft.length < 2) return "Add at least two waypoints.";
  if (gps.draft.some((id, index) => id === gps.draft[index - 1])) return "Remove adjacent duplicates before loading.";
  if (gps.draft.length > waypointLimit || gps.draft.some((id) => waypoint(id) !== id)) return "Check the draft waypoints.";
  return null;
}

export function loadRoute(gps: GPS): GPS {
  return gpsIssue(gps) ? gps : { ...gps, loaded: [...gps.draft], entry: "", before: null };
}

export function discardEdits(gps: GPS): GPS {
  return { ...gps, draft: [...gps.loaded], entry: "", before: null };
}

export const sections = { radios: "Radios", xpdr: "Transponder", gps: "GPS" };
export type Section = keyof typeof sections;

export type Step = {
  title: string;
  panel: Section;
  task: string;
  hint: string;
};

export const exercise: Step[] = [
  {
    title: "Prepare a frequency",
    panel: "radios",
    task: "Tune COM 1 standby to 122.450 MHz. Keep 121.700 active.",
    hint: "Type in the amber field or use + MHz once and + kHz twice from the initial setting.",
  },
  {
    title: "Route the audio",
    panel: "radios",
    task: "Swap COM 1 to 122.450. Select MIC 1 and keep monitoring COM 2 on 119.850.",
    hint: "Use the two-way arrow on COM 1. Select MIC 1 and turn on MON 2. The MIC radio is always received.",
  },
  {
    title: "Enter the assigned code",
    panel: "xpdr",
    task: "Set simulated code 4632 and select ALT. Assume a working altitude encoder.",
    hint: "Use digits 0–7. The fourth digit replaces the previous code. Choose ALT separately.",
  },
  {
    title: "Build the route",
    panel: "gps",
    task: "Load HOME → LAKE → FIELD in that order. Read back the loaded route.",
    hint: "Add the three waypoint keys in order, check the draft and press Load route.",
  },
  {
    title: "Amend the route",
    panel: "gps",
    task: "Insert RIDGE between LAKE and FIELD. Apply the amendment and read back the new sequence.",
    hint: "Choose Before FIELD under Insert position, add RIDGE, then press Apply amendment.",
  },
  {
    title: "Switch radios",
    panel: "radios",
    task: "Activate 124.625 on COM 2. Select MIC 2 and monitor COM 1. Keep the code, ALT and amended route.",
    hint: "Fine-tune COM 2 standby and swap. Select MIC 2 and MON 1. Check both active frequencies, code 4632 in ALT and HOME → LAKE → RIDGE → FIELD.",
  },
];

// Check cumulative settings again on every step. Changing other instruments
// must never leave a stale success indication or silently advance the drill.
export function discrepancy(panel: Panel, step: number): { panel: Section; message: string } | null {
  const { com, audio, xpdr, gps } = panel;
  const radios = (message: string) => ({ panel: "radios" as const, message });
  if (!step) {
    if (com[1].active !== 121700) return radios("COM 1 active changed. Put 121.700 back on active.");
    if (parseChannel(com[1].standby) !== 122450) return radios("COM 1 standby should read 122.450.");
    return null;
  }
  const last = step === exercise.length - 1;
  if (com[1].active !== 122450) return radios("COM 1 active should read 122.450.");
  const target = last ? 124625 : 119850;
  if (com[2].active !== target) return radios("COM 2 active should read " + mhz(target) + ".");
  if (comIds.some((id) => parseChannel(com[id].standby) === null)) return radios("Finish the standby frequency entry.");
  const mic = last ? 2 : 1;
  if (audio.mic !== mic) return radios("Select MIC " + mic + ".");
  if (receivers(audio).length !== 2) return radios("Monitor COM " + (last ? 1 : 2) + " as well.");
  if (!audio.volume) return radios("Raise headset volume above zero.");
  if (step >= 2) {
    if (xpdr.pending) return { panel: "xpdr", message: "Complete or cancel the partial code." };
    if (xpdr.code !== "4632") return { panel: "xpdr", message: "Check the four digits against 4632." };
    if (xpdr.mode !== "ALT") return { panel: "xpdr", message: "Select ALT for this exercise." };
  }
  if (step >= 3) {
    const target = step === 3 ? ["HOME", "LAKE", "FIELD"] : shortcuts;
    if (gps.entry.trim() || !sameRoute(gps.draft, gps.loaded)) return { panel: "gps", message: "Finish or discard the GPS draft changes." };
    if (!sameRoute(gps.loaded, target)) return { panel: "gps", message: "Loaded route should be " + target.join(" → ") + "." };
  }
  return null;
}

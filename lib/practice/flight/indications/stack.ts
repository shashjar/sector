import {
  changeOrder, discardEdits, enterCode, freshPanel, gpsIssue, insert, loadRoute, mhz, sameRoute,
  type GPS, type Radio, type Transponder,
} from "../../avionics";
import { changeCom, type ComControl, type ComState } from "../com";
import type { StackId } from "../interior/panel";

// IDs match the individually pickable hardware in interior/instruments/stack.ts.
// Clockwise degrees from vertical. A press has physical travel even when dark.
const key = (part: StackId) => ({ part, kind: "key", travelM: 0.002 } as const);
const dial = (part: StackId) => ({ part, kind: "dial", stepDeg: 15 } as const);
const selector = (part: StackId, stepDeg = 45) => ({ part, kind: "selector", stepDeg } as const);
export const stackControls = {
  mic: selector("audio"), monitor1: key("audio"), monitor2: key("audio"), volume: selector("audio", 2.7),
  "com1-outer": dial("com1"), "com1-inner": dial("com1"), "com1-transfer": key("com1"),
  "nav-outer": dial("com1"), "nav-inner": dial("com1"), "nav-transfer": key("com1"),
  "com2-outer": dial("com2"), "com2-inner": dial("com2"), "com2-transfer": key("com2"),
  "navigator-outer": dial("navigator"), "navigator-inner": dial("navigator"),
  "navigator-add": key("navigator"), "navigator-del": key("navigator"), "navigator-load": key("navigator"),
  "navigator-act": key("navigator"), "navigator-src": key("navigator"), "navigator-cxl": key("navigator"),
  "digit-0": key("transponder"), "digit-1": key("transponder"), "digit-2": key("transponder"),
  "digit-3": key("transponder"), "digit-4": key("transponder"), "digit-5": key("transponder"),
  "digit-6": key("transponder"), "digit-7": key("transponder"),
  clear: key("transponder"), cancel: key("transponder"), mode: selector("transponder"),
};
type Controls = typeof stackControls;
export type KeyId = { [K in keyof Controls]: Controls[K]["kind"] extends "key" ? K : never }[keyof Controls];
export type DialId = Exclude<keyof Controls, KeyId>;
type Encoder = Exclude<DialId, "mic" | "volume" | "mode">;
export type InstrumentCommand =
  | { kind: "com"; action: ComControl }
  | { kind: "nav-standby"; value: string }
  | { kind: "press"; id: KeyId }
  | { kind: "turn"; id: DialId; direction: -1 | 1 };

const fixes = ["DAM", "QUARRY", "BRIDGE"];
const modes = ["STBY", "ON", "ALT"] as const;
const wrap = (n: number, count: number) => (n + count) % count;
export type Stack = Readonly<{
  com: ComState; nav: Radio; xpdr: Transponder; gps: GPS;
  source: "NAV" | "GPS"; leg: number | null;
  fix: number; cursor: number;
  encoders: Readonly<Record<Encoder, number>>;
}>;

export function startStack(com: ComState): Stack {
  const { gps, xpdr } = freshPanel();
  return {
    com, gps, xpdr, nav: { active: 113200, standby: "111.500" }, source: "NAV",
    leg: null, fix: 0, cursor: 0, encoders: {
      "com1-inner": 0, "com1-outer": 0, "com2-inner": 0, "com2-outer": 0,
      "nav-inner": 0, "nav-outer": 0, "navigator-inner": 0, "navigator-outer": 0,
    },
  };
}

export function stackPositions({ com, xpdr, encoders }: Stack): Record<DialId, number> {
  return {
    ...encoders, mic: com.audio.mic === 1 ? -22.5 : 22.5, volume: 2.7 * com.audio.volume - 135,
    mode: 45 * (modes.indexOf(xpdr.mode) - 1),
  };
}

export function powerStack(s: Stack, powered: boolean): Stack {
  if (powered === s.com.powered) return s;
  const com = changeCom(s.com, { kind: "power", powered });
  return powered ? { ...s, com } : {
    ...s, com, gps: discardEdits(s.gps), cursor: 0, fix: 0, xpdr: enterCode(s.xpdr, "cancel"),
  };
}

export function parseNav(value: string) {
  const match = typeof value === "string" && /^(1\d\d)(?:\.(\d{1,3})|(\d{3}))?$/.exec(value.trim());
  if (!match) return null;
  const n = Number(match[1] + (match[2] ?? match[3] ?? "").padEnd(3, "0"));
  return n >= 108000 && n <= 117950 && n % 50 === 0 ? n : null;
}

export function localLeg(gps: { loaded: readonly string[] }, i: number | null) {
  return i !== null && Number.isInteger(i) && i >= 0 && gps.loaded[i] === "DAM" && gps.loaded[i + 1] === "QUARRY";
}

// The outer selector visits every draft insertion point, then every loaded leg.
export function selection({ gps, cursor, fix }: Stack) {
  const leg = cursor - gps.draft.length - 1;
  return {
    fix: fixes[fix], before: leg < 0 ? cursor : null, leg: leg < 0 ? null : leg,
    loadIssue: gpsIssue(gps), supported: leg >= 0 && localLeg(gps, leg),
  };
}

function turn(s: Stack, id: DialId, direction: -1 | 1): Stack {
  if (id === "mic") return { ...s, com: changeCom(s.com, { kind: "mic", com: direction === 1 ? 2 : 1 }) };
  if (id === "volume") return {
    ...s, com: changeCom(s.com, { kind: "volume", volume: s.com.audio.volume + direction }),
  };
  if (id === "mode") {
    const mode = modes[modes.indexOf(s.xpdr.mode) + direction];
    return mode ? { ...s, xpdr: { ...s.xpdr, mode } } : s;
  }
  const angle = wrap(s.encoders[id] + direction * stackControls[id].stepDeg, 360);
  const next = { ...s, encoders: { ...s.encoders, [id]: angle } };
  if (!s.com.powered) return next;
  if (id === "navigator-inner") return { ...next, fix: wrap(s.fix + direction, fixes.length) };
  if (id === "navigator-outer") {
    const count = s.gps.draft.length + 1 + Math.max(0, s.gps.loaded.length - 1);
    return { ...next, cursor: wrap(s.cursor + direction, count) };
  }
  const whole = id.endsWith("-outer");
  if (id.startsWith("nav-")) {
    const channel = parseNav(s.nav.standby);
    if (channel === null) return s;
    const base = Math.floor(channel / 1000), fine = channel % 1000;
    const tuned = whole ? (108 + wrap(base - 108 + direction, 10)) * 1000 + fine
      : base * 1000 + wrap(fine + 50 * direction, 1000);
    return { ...next, nav: { ...s.nav, standby: mhz(tuned) } };
  }
  const com = id.startsWith("com1") ? 1 : 2;
  return { ...next, com: changeCom(s.com, { kind: "tune", com, dial: whole ? "MHz" : "kHz", direction }) };
}

function press(s: Stack, id: KeyId): Stack {
  if (!s.com.powered) return s;
  const selected = selection(s);
  switch (id) {
    case "monitor1": case "monitor2": {
      const com = id === "monitor1" ? 1 : 2;
      return { ...s, com: changeCom(s.com, { kind: "monitor", com, on: !s.com.audio.monitor[com] }) };
    }
    case "com1-transfer": case "com2-transfer":
      return { ...s, com: changeCom(s.com, { kind: "transfer", com: id === "com1-transfer" ? 1 : 2 }) };
    case "nav-transfer": {
      const active = parseNav(s.nav.standby);
      return active === null ? s : { ...s, nav: { active, standby: mhz(s.nav.active) } };
    }
    case "navigator-src": return { ...s, source: s.source === "NAV" ? "GPS" : "NAV" };
    case "navigator-add": {
      if (selected.before === null) return s;
      const gps = insert({ ...s.gps, before: selected.before }, selected.fix);
      return gps.draft.length === s.gps.draft.length ? s : { ...s, gps, cursor: s.cursor + 1 };
    }
    case "navigator-del": {
      if (selected.before === null || !s.gps.draft[selected.before]) return s;
      return { ...s, gps: changeOrder(s.gps, selected.before, "remove") };
    }
    case "navigator-cxl": return { ...s, gps: discardEdits(s.gps), cursor: 0 };
    case "navigator-load": {
      if (selected.loadIssue) return s;
      const gps = loadRoute(s.gps);
      return { ...s, gps, cursor: gps.draft.length + 1, leg: sameRoute(s.gps.loaded, gps.loaded) ? s.leg : null };
    }
    case "navigator-act": return selected.supported ? { ...s, leg: selected.leg } : s;
    default: return { ...s, xpdr: enterCode(s.xpdr, id.startsWith("digit-") ? id.slice(-1) : id) };
  }
}

function hardware(id: keyof Controls): Controls[keyof Controls] | undefined {
  return typeof id === "string" && Object.hasOwn(stackControls, id) ? stackControls[id] : undefined;
}

export function changeStack(s: Stack, command: InstrumentCommand): Stack {
  if (!command || typeof command !== "object") return s;
  switch (command.kind) {
    case "com": {
      const a = command.action;
      // Only the host can switch power or inject a receiver fault.
      if (!a || !["standby", "tune", "transfer", "mic", "monitor", "volume"].includes(a.kind)) return s;
      if (a.kind === "tune") {
        if ((a.com !== 1 && a.com !== 2) || (a.dial !== "MHz" && a.dial !== "kHz")) return s;
        const id = ("com" + a.com + (a.dial === "MHz" ? "-outer" : "-inner")) as DialId;
        return changeStack(s, { kind: "turn", id, direction: a.direction });
      }
      const com = changeCom(s.com, a);
      return com === s.com ? s : { ...s, com };
    }
    case "nav-standby": {
      const value = parseNav(command.value);
      return s.com.powered && value !== null ? { ...s, nav: { ...s.nav, standby: mhz(value) } } : s;
    }
    case "turn": {
      if (command.direction !== -1 && command.direction !== 1) return s;
      const control = hardware(command.id);
      if (!control || control.kind === "key") return s;
      return turn(s, command.id, command.direction);
    }
    case "press":
      if (hardware(command.id)?.kind !== "key") return s;
      return press(s, command.id);
    default: return s;
  }
}

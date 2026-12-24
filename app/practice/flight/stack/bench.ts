import { mhz } from "@/lib/practice/avionics";
import { routeCom, startCom } from "@/lib/practice/flight/com";
import {
  changeInstruments, instrumentLimit, instrumentSeat, panelReading, stackControls, startIndications, stepIndications,
  type Indications, type InstrumentCommand, type KeyId, type DialId,
} from "@/lib/practice/flight/indications";
import { readInstrument, type StackId } from "@/lib/practice/flight/interior/panel";
import { isControl, isKey, positionLabel } from "@/lib/practice/flight/stack";
import { parked, type Model } from "@/lib/practice/flight/session";
import { startSurface } from "@/lib/practice/flight/surface";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { calm } from "@/lib/practice/flight/weather/fixtures";
import {
  cockpitSeat, commandCockpit, releaseCockpit, startCockpit, stepCockpit,
  type CockpitCommand, type CockpitState,
} from "../cockpit/model";

// A stationary control bench. Use the destination rehearsal presets at the
// ramp. No aircraft motion, usable NAV signal, broadcast or actual transmitter.
const motion = { kind: "surface", ...startSurface(), curvatureRadPerM: 0 } as const;
const weather = (() => {
  const forecast = prepareWeather(calm);
  if (!forecast.ok) throw new Error(forecast.path);
  return forecast.timeline[0];
})();
const pose = {
  positionM: [motion.eastM, motion.northM, 0], headingTrueDeg: motion.headingTrueDeg,
  pitchDeg: 0, bankDeg: 0,
} as const;
export type Bench = { cockpit: CockpitState; instruments: Indications };
export type Command = CockpitCommand | { kind: "instrument"; action: InstrumentCommand };

const names: Record<KeyId | DialId, string> = {
  mic: "MIC", volume: "Volume", monitor1: "Monitor COM 1", monitor2: "Monitor COM 2",
  "com1-inner": "COM 1 kHz", "com1-outer": "COM 1 MHz", "com1-transfer": "Transfer COM 1",
  "com2-inner": "COM 2 kHz", "com2-outer": "COM 2 MHz", "com2-transfer": "Transfer COM 2",
  "nav-inner": "NAV kHz", "nav-outer": "NAV MHz", "nav-transfer": "Transfer NAV",
  "navigator-inner": "Fix", "navigator-outer": "Position", "navigator-add": "Add fix", "navigator-del": "Delete fix",
  "navigator-load": "Load route", "navigator-act": "Activate leg", "navigator-src": "CDI source", "navigator-cxl": "Cancel edits",
  "digit-0": "0", "digit-1": "1", "digit-2": "2", "digit-3": "3",
  "digit-4": "4", "digit-5": "5", "digit-6": "6", "digit-7": "7",
  clear: "Clear last digit", cancel: "Cancel entry", mode: "Mode",
};
function describe(action: InstrumentCommand): [StackId, string] | null {
  if (!action || typeof action !== "object") return null;
  if (action.kind === "nav-standby") return ["com1", "NAV standby"];
  if (action.kind === "com") {
    const a = action.action;
    if (!a) return null;
    if (a.kind === "volume") return ["audio", names.volume];
    if (a.com !== 1 && a.com !== 2) return null;
    if (a.kind === "mic" || a.kind === "monitor") return ["audio", a.kind === "mic" ? names.mic : "Monitor COM " + a.com];
    if (a.kind !== "standby" && a.kind !== "tune" && a.kind !== "transfer") return null;
    return [a.com === 1 ? "com1" : "com2", "COM " + a.com + " " + a.kind];
  }
  if (!isControl(action.id) || (action.kind !== "turn" && action.kind !== "press")) return null;
  if (isKey(action.id) !== (action.kind === "press")) return null;
  if (action.kind === "turn" && action.direction !== 1 && action.direction !== -1) return null;
  const suffix = action.kind === "turn" ? (action.direction === 1 ? " +" : " −") : "";
  return [stackControls[action.id].part, names[action.id] + suffix];
}

function event([unit, label]: [StackId, string], before: Indications, after: Indications) {
  const { transmit, receive } = routeCom(after.stack.com);
  const seat = instrumentSeat(after);
  const panel = panelReading(seat);
  const selector = unit === "navigator" && seat.selector && panel
    ? " · " + positionLabel(seat.selector, panel.draft.length) + " · " + seat.selector.fix : "";
  return {
    source: "pilot", kind: "stack", entity: label,
    data: {
      changed: before !== after,
      display: panel ? readInstrument(unit, panel) + selector : "Unavailable",
      transmit: transmit ? transmit.com + " · " + mhz(transmit.channelKHz) : "None",
      receive: receive.map(r => r.com + " · " + mhz(r.channelKHz)).join(" / ") || "None",
    },
  } as const;
}

export function model(): Model<Bench, Command> {
  const cockpit = startCockpit("ready");
  const instruments = startIndications({ tick: 0, weather, motion, systems: cockpit.systems }, startCom("cruise"));
  return {
    ...parked, content: "stack", world: { cockpit, instruments },
    release: world => ({ ...world, cockpit: releaseCockpit(world.cockpit) }),
    change(world, action, tick) {
      // The panel has a fixed matched-pressure requirement. Withhold
      // physical controls as well as the 3D view on an unsupported sample.
      if (instrumentLimit(instrumentSeat(world.instruments))) return { world, suspend: true };
      if (action.source === "step") {
        const { state } = stepCockpit(world.cockpit);
        const next = stepIndications(world.instruments, { tick, motion, weather, systems: state.systems });
        return { world: { cockpit: state, instruments: next } };
      }
      if (action.source !== "pilot") return { world };
      const c = action.command;
      if (c.kind === "instrument") {
        const description = describe(c.action);
        if (!description) return { world, suspend: true };
        const next = changeInstruments(world.instruments, c.action);
        return { world: { ...world, instruments: next }, evidence: [event(description, world.instruments, next)] };
      }
      const next = commandCockpit(world.cockpit, c, 0);
      return next ? { world: { ...world, cockpit: next } } : { world, suspend: true };
    },
  };
}

export function observe({ cockpit, instruments }: Bench) {
  const settings = cockpitSeat(cockpit);
  const reading = instrumentSeat(instruments);
  const indications = panelReading(reading);
  const seat = indications && { tick: instruments.tick, pose, weather, indications, controls: settings.controls };
  return { seat, settings, reading };
}

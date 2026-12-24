// Trainer A only. These are switch positions and signal paths, never a live
// receiver, a source of weather, or evidence that a pilot heard a whole call.
import { comIds, freshPanel, mhz, parseChannel, receivers, swap, tune, type Com, type Radio } from "../avionics";
import { parseCall, type ParsedCall } from "./calls";
import { services, start } from "./fixtures/localLesson";

type Pair<T> = Readonly<Record<Com, T>>;
export type ComState = Readonly<{
  powered: boolean;
  available: Pair<boolean>;
  radio: Pair<Readonly<Radio>>;
  audio: Readonly<{ mic: Com; monitor: Pair<boolean>; volume: number }>;
  generation: Pair<number>;
}>;

export type ComControl =
  | { kind: "standby"; com: Com; value: string }
  | { kind: "tune"; com: Com; dial: "MHz" | "kHz"; direction: -1 | 1 }
  | { kind: "transfer"; com: Com }
  | { kind: "mic"; com: Com }
  | { kind: "monitor"; com: Com; on: boolean }
  | { kind: "volume"; volume: number };

type ComAction = ComControl
  | { kind: "power"; powered: boolean }
  | { kind: "receiver"; com: Com; available: boolean };

type Path = Readonly<{ com: Com; channelKHz: number }>;
type Reception = Path & Readonly<{ generation: number }>;
export type ComRoute = Readonly<{ transmit: Path | null; receive: readonly Reception[] }>;

export function startCom(preset: "ready" | "cruise" = "ready"): ComState {
  const { com, audio } = freshPanel();
  // docs/product/flight/flight-deck.md, cruise toward Alder Bend.
  if (preset === "cruise") {
    com[1].active = 122450;
    com[2].standby = "124.575";
  }
  return {
    powered: true, available: { 1: true, 2: true }, generation: { 1: 0, 2: 0 },
    radio: com, audio: { ...audio, mic: start.transmitter },
  };
}

export function routeCom(state: ComState): ComRoute {
  const { powered, audio, available, radio, generation } = state;
  return {
    transmit: powered ? { com: audio.mic, channelKHz: radio[audio.mic].active } : null,
    receive: powered && audio.volume > 0 ? receivers(audio).filter(com => available[com])
      .map(com => ({ com, channelKHz: radio[com].active, generation: generation[com] })) : [],
  };
}

// Save routeCom when scheduling. Resolve after tuning, only for this session
// and turn. The host separately checks airtime, coverage and actual delivery.
// Two receivers on the same channel give two possible paths for ONE call.
export function receiveCom(state: ComState, sent: ComRoute, channelKHz: number) {
  return routeCom(state).receive.filter(path => path.channelKHz === channelKHz && sent.receive.some(old =>
    old.com === path.com && old.channelKHz === channelKHz && old.generation === path.generation));
}

function adjust(state: ComState, action: ComAction): ComState {
  const { audio, radio, powered } = state;
  if (!action || typeof action !== "object") return state;
  if (action.kind !== "volume" && action.kind !== "power" && !comIds.includes(action.com)) return state;
  // Physical selectors retain position even with a dark display. Electronic
  // keys and tuning require a usable avionics bus supplied by the host.
  switch (action.kind) {
    case "power":
      return typeof action.powered !== "boolean" || action.powered === powered ? state : { ...state, powered: action.powered };
    case "receiver":
      return typeof action.available !== "boolean" || action.available === state.available[action.com] ? state
        : { ...state, available: { ...state.available, [action.com]: action.available } };
    case "volume":
      if (!Number.isInteger(action.volume) || action.volume < 0 || action.volume > 100 || action.volume === audio.volume) return state;
      return { ...state, audio: { ...audio, volume: action.volume } };
    case "mic":
      return audio.mic === action.com ? state : { ...state, audio: { ...audio, mic: action.com } };
    case "monitor":
      return !powered || typeof action.on !== "boolean" || audio.monitor[action.com] === action.on ? state
        : { ...state, audio: { ...audio, monitor: { ...audio.monitor, [action.com]: action.on } } };
  }
  if (!powered) return state;
  const current = radio[action.com];
  let next: Radio;
  if (action.kind === "standby") {
    const channel = typeof action.value === "string" ? parseChannel(action.value) : null;
    if (channel === null) return state;
    next = { ...current, standby: mhz(channel) };
  } else if (action.kind === "tune") {
    if ((action.dial !== "MHz" && action.dial !== "kHz") || (action.direction !== -1 && action.direction !== 1)) return state;
    next = tune(current, action.dial, action.direction);
  } else if (action.kind === "transfer") {
    next = swap(current);
  } else return state;
  return next.active === current.active && next.standby === current.standby ? state
    : { ...state, radio: { ...radio, [action.com]: next } };
}

export function changeCom(state: ComState, action: ComAction): ComState {
  const next = adjust(state, action);
  if (next === state) return state;
  const after = routeCom(next);
  const lost = routeCom(state).receive.filter(path => !after.receive.some(current =>
    current.com === path.com && current.channelKHz === path.channelKHz));
  if (!lost.length) return next;
  const generation = { ...state.generation };
  for (const { com } of lost) generation[com]++;
  return { ...next, generation };
}

// A bounded Ground → Tower exchange at the 27 hold. The host keeps original
// turns and routes. No automatic transfer, runway authority or generated reply.
export type Handoff = Readonly<{
  mode: "contact" | "monitor";
  phase: "assigned" | "acknowledged" | "checked-in";
}>;

const { ground, tower } = services;

function addressed(call: ParsedCall, station: "Ground" | "Tower", detail: "frequency" | "holdShort") {
  const named = call.station;
  return call.aircraft === start.callsign && !call.issues.length
    && (!named || named === station || named === "Alder Bend " + station)
    && call.fields.every(f => f.kind === "aircraft" || f.kind === "station" || f.kind === detail);
}

function transferMode(call: ParsedCall) {
  const target = call.fields.find(f => f.kind === "frequency" && !f.superseded);
  if (!addressed(call, "Ground", "frequency") || target?.value !== mhz(tower.channelKHz)
    || (target.target !== tower.station && target.target !== "Tower")) return null;
  return target.action === "contact" || target.action === "monitor" ? target.action : null;
}

export function hearHandoff(state: ComState, sent: ComRoute,
  transmission: Readonly<{ station: string; channelKHz: number; text: string }>): Handoff | null {
  if (transmission.station !== ground.station || transmission.channelKHz !== ground.channelKHz
    || !receiveCom(state, sent, transmission.channelKHz).length) return null;
  const call = parseCall(transmission.text, "controller");
  const mode = transferMode(call);
  return mode && call.intent === "instruction" ? { mode, phase: "assigned" } : null;
}

// A check-in means the call reached Tower. Its response still has to travel
// back through receiveCom. MONITOR asks for listening, never a check-in.
export function callHandoff(state: ComState, handoff: Handoff, text: string): Handoff {
  const tx = routeCom(state).transmit?.channelKHz;
  const call = parseCall(text);
  if (handoff.phase === "assigned") {
    if (tx === ground.channelKHz && call.intent === "readback" && transferMode(call) === handoff.mode) {
      return { ...handoff, phase: "acknowledged" };
    }
  } else if (handoff.phase === "acknowledged" && handoff.mode === "contact" && tx === tower.channelKHz
    && call.station && addressed(call, "Tower", "holdShort") && call.intent === "readback"
    && call.fields.some(f => f.kind === "holdShort" && f.value === "27" && (!f.at || f.at === "B"))) {
    return { ...handoff, phase: "checked-in" };
  }
  return handoff;
}

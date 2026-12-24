// Sector Trainer A. See docs/product/flight/{trainer,flight-deck}.md.
// This control layer does not advance motion or synthesize instrument readings.
import { engage, type ControlAction, type ControlFrame } from "./input";
import { stepMs, type Evidence } from "./session";
import {
  coldSystems, releaseStarter, runningSystems, stepSystems, type SystemsControls, type TrainerSystems,
} from "./systems";

const centered = { pitch: 0, roll: 0, rudder: 0, brake: 0, ptt: false };
type Manual = Readonly<typeof centered & { parkingBrake: boolean; trim: number }>;
/** Also the input to the physical deck. Pitch + pulls, roll and rudder +
 * point right, trim + is nose up. All signed −1…1. The linked brake is 0…1. */
export type PhysicalControls = SystemsControls & Manual;
export type CockpitSeat = Readonly<{
  controls: PhysicalControls;
  assist: "yoke" | null;
  look: number;
  power: Readonly<{ volts: 24 | 28 | null; avionics: boolean }>;
}>;
export type CockpitCommand =
  | { kind: "control"; frame: ControlFrame }
  | { kind: "handoff"; yoke: "pilot" | "assist" };

export type CockpitState = Pick<CockpitSeat, "look" | "assist"> & Readonly<{
  systems: TrainerSystems;
  manual: Manual;
  pending: Partial<SystemsControls>;
}>;

export function startCockpit(preset: "cold" | "ready"): CockpitState {
  return {
    systems: preset === "cold" ? coldSystems() : runningSystems(),
    manual: { ...centered, parkingBrake: true, trim: 0 }, pending: {}, look: 0, assist: null,
  };
}

export function cockpitSeat({ systems, manual, look, assist }: CockpitState): CockpitSeat {
  return {
    controls: { ...systems.controls, ...manual }, look, assist,
    power: { volts: systems.busV || null, avionics: systems.avionicsPowered },
  };
}

// A release between consecutive presses in one step must break the previous
// crank. A press and release both before the first step cannot spend power.
function keyUp(state: CockpitState): CockpitState {
  if ((state.pending.ignition ?? state.systems.controls.ignition) !== "start") return state;
  return { ...state, systems: releaseStarter(state.systems), pending: { ...state.pending, ignition: "run" } };
}

/** Session release hook. Discard uncommitted changes and preserve latches. */
export function releaseCockpit(state: CockpitState): CockpitState {
  return {
    ...state, systems: releaseStarter(state.systems), pending: {},
    manual: { ...state.manual, ...centered }, look: 0,
  };
}

function apply(state: CockpitState, action: ControlAction) {
  const { manual, pending } = state;
  switch (action.kind) {
    case "hold":
    case "release": {
      const held = action.kind === "hold";
      switch (action.control) {
        case "start": return held ? { ...state, pending: { ...pending, ignition: "start" as const } } : keyUp(state);
        case "transmit": return { ...state, manual: { ...manual, ptt: held } };
        case "look": return { ...state, look: held ? action.value : 0 };
        default: return { ...state, manual: { ...manual, [action.control]: held ? action.value : 0 } };
      }
    }
    case "neutral": return { ...keyUp(state), manual: { ...manual, ...centered }, look: 0 };
    case "reset-view": return { ...state, look: 0 };
    case "trim": {
      const trim = Math.max(-1, Math.min(1, (manual.trim * 24 + action.step) / 24));
      return { ...state, manual: { ...manual, trim } };
    }
    case "set": {
      if (action.control === "trim" || action.control === "parkingBrake") {
        return { ...state, manual: { ...manual, [action.control]: action.value } };
      }
      if (action.control === "ignition") {
        return { ...keyUp(state), pending: { ...pending, ignition: action.value } };
      }
      return { ...state, pending: { ...pending, [action.control]: action.value } };
    }
  }
}

function validFrame(frame: ControlFrame) {
  if (!frame || typeof frame !== "object" || Array.isArray(frame)) return false;
  const { actions, source } = frame;
  if (!["keyboard", "touch", "pointer", "activation"].includes(source)) return false;
  // At most the seven spring releases plus a neutral command. Iterate
  // explicitly because Array.every skips holes in a sparse collection.
  if (!Array.isArray(actions) || !actions.length || actions.length > 8) return false;
  for (const action of actions) {
    if (!action || typeof action !== "object" || Array.isArray(action)) return false;
  }
  if (actions.every(a => a.kind !== "release")) return !!engage([], { source, id: 0 }, actions);
  // A single gesture may return one or both yoke axes. A neutral command
  // may additionally release every other hold in the same input frame.
  const released = new Set<string>();
  for (const [index, action] of actions.entries()) {
    if (action.kind === "release") {
      if (!["pitch", "roll", "rudder", "brake", "start", "transmit", "look"].includes(action.control)
        || released.has(action.control)) return false;
      released.add(action.control);
    } else {
      return index === actions.length - 1 && (action.kind === "neutral"
        || (action.kind === "reset-view" && released.size === 1 && released.has("look")));
    }
  }
  return released.size === 1 || (released.size === 2 && released.has("pitch") && released.has("roll"));
}

export type ParkingDecline = Readonly<{ tick: number; evidence: Evidence }>;

/** The moving lessons can decline a single latch request without losing
 * control. Null speed means the wheels have left the surface. All other
 * frames, including releases and malformed inputs, go to commandCockpit. */
export function declinedParkingSet(command: CockpitCommand, speedMps: number | null, tick: number): ParkingDecline | null {
  if (speedMps !== null && (!Number.isFinite(speedMps) || speedMps <= 0)) return null;
  if (!command || typeof command !== "object" || Array.isArray(command) || command.kind !== "control") return null;
  const { frame } = command;
  const action = frame?.actions?.[0];
  if (action?.kind !== "set" || action.control !== "parkingBrake" || action.value !== true
    || frame.actions.length !== 1 || !validFrame(frame)) return null;
  const evidence: Evidence = {
    source: "pilot", kind: "declined", entity: "parkingBrake",
    data: { input: "set", value: true, source: frame.source, speedMps },
  };
  return { tick, evidence };
}

export function parkingNotice(decline: ParkingDecline | undefined, tick: number) {
  return decline && decline.tick <= tick && (tick - decline.tick) * stepMs < 3000
    ? "Stop before setting the parking brake." : null;
}

/** Apply whole frames in order. Supply actual speed at the start of the
 * step. On null, suspend the session to avoid stranding a held control. */
export function commandCockpit(state: CockpitState, command: CockpitCommand, speedMps: number): CockpitState | null {
  if (!command || typeof command !== "object" || Array.isArray(command)) return null;
  if (command.kind === "handoff") {
    if (command.yoke !== "pilot" && command.yoke !== "assist") return null;
    const assist = command.yoke === "assist" ? "yoke" : null;
    return state.assist === assist ? state : {
      ...state, assist, manual: { ...state.manual, pitch: 0, roll: 0 },
    };
  }
  if (command.kind !== "control" || !validFrame(command.frame)) return null;
  const { actions } = command.frame;
  for (const action of actions) {
    if (state.assist && action.kind === "hold" && (action.control === "pitch" || action.control === "roll")) return null;
    if (action.kind === "set" && action.control === "parkingBrake" && action.value && speedMps !== 0) return null;
  }
  return actions.reduce<CockpitState>(apply, state);
}

/** Call once on the session's physical step. Pass drive to motion for this
 * interval. It can still be zero when a newly started engine shows rpm. */
export function stepCockpit(state: CockpitState) {
  const { state: systems, drive } = stepSystems(state.systems, state.pending);
  return { state: { ...state, systems, pending: {} }, drive };
}

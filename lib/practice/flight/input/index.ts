// Trainer A, docs/product/flight/flight-deck.md. Record named actions only.
// Browser handles and pointer coordinates never enter a simulation snapshot.
export type Source = "keyboard" | "pointer" | "touch" | "activation";
export type Origin = Readonly<{ source: Source; id: string | number }>;

// Pitch +1 pulls, roll/rudder/look +1 turn right, −1 reverses and 0 centers.
// Linked brake spans 0…1. Start and transmit hold at 1 until release. A
// release returns spring axes to 0 and the starter key to RUN immediately.
export type Spring = "pitch" | "roll" | "rudder" | "look" | "brake" | "start" | "transmit";
type Latches = {
  battery: boolean; alternator: boolean; avionics: boolean; fuelValve: boolean;
  parkingBrake: boolean; ignition: "off" | "run"; mixture: "cutoff" | "run";
  throttle: number; flapsDeg: 0 | 10 | 20; trim: number;
};
type SetAction = { [K in keyof Latches]: { kind: "set"; control: K; value: Latches[K] } }[keyof Latches];

// Throttle 0…1, trim −1…1 (positive nose up), one trim step = 1/24 turn.
// The receiving model owns latch values, limits, assists and interlocks.
export type Actuation = Readonly<
  | { kind: "hold"; control: Spring; value: number }
  | SetAction
  | { kind: "trim"; step: -1 | 1 }
  | { kind: "reset-view" | "neutral" }
>;
export type ControlAction = Actuation | Readonly<{ kind: "release"; control: Spring }>;
export type ControlFrame = Readonly<{ source: Source; actions: readonly ControlAction[] }>;

function valid(a: Actuation) {
  if (!a || typeof a !== "object") return false;
  switch (a.kind) {
    case "hold":
      if (a.control === "start" || a.control === "transmit") return a.value === 1;
      if (!["pitch", "roll", "rudder", "look", "brake"].includes(a.control)) return false;
      return Number.isFinite(a.value) && a.value >= (a.control === "brake" ? 0 : -1) && a.value <= 1;
    case "set":
      switch (a.control) {
        case "throttle": return Number.isFinite(a.value) && a.value >= 0 && a.value <= 1;
        case "trim": return Number.isFinite(a.value) && Math.abs(a.value) <= 1;
        case "flapsDeg": return [0, 10, 20].includes(a.value);
        case "ignition": return a.value === "off" || a.value === "run";
        case "mixture": return a.value === "cutoff" || a.value === "run";
        case "battery": case "alternator": case "avionics": case "fuelValve": case "parkingBrake":
          return typeof a.value === "boolean";
        default: return false;
      }
    case "trim": return a.step === 1 || a.step === -1;
    case "reset-view": case "neutral": return true;
    default: return false;
  }
}

function target(a: Actuation) {
  if (a.kind === "hold" && a.control === "start") return "ignition";
  return "control" in a ? a.control : a.kind;
}

type Claim = Readonly<{ origin: Origin; actions: readonly Actuation[]; deferred: boolean }>;
export type Captures = readonly Claim[];
type Result = Readonly<{ captures: Captures; frame: ControlFrame | null }>;
const result = (captures: Captures, origin: Origin, actions: readonly ControlAction[]): Result =>
  ({ captures, frame: actions.length ? { source: origin.source, actions } : null });

function releases(captures: Captures): ControlAction[] {
  return captures.flatMap(c => c.actions.flatMap(a =>
    a.kind === "hold" ? [{ kind: "release" as const, control: a.control }] : []));
}

function apply(captures: Captures, origin: Origin, actions: readonly Actuation[]) {
  const reset = actions[0].kind;
  if (reset === "neutral") return result([], origin, [...releases(captures), ...actions]);
  if (reset === "reset-view") {
    const looks = captures.filter(c => c.actions.some(a => target(a) === "look"));
    return result(captures.filter(c => !looks.includes(c)), origin, [...releases(looks), ...actions]);
  }
  return result(captures, origin, actions);
}

/** Claim a complete gesture or none of it. A yoke can take pitch and roll
 * together. A second pointer may still brake. A tap commits inside on up. */
export function engage(
  captures: Captures, origin: Origin, actions: readonly Actuation[], deferred = false,
): Result | null {
  if (!actions.length || !actions.every(valid)) return null;
  if (deferred && actions.some(a => a.kind === "hold")) return null;
  if (actions.length > 1 && !actions.every(a => a.kind === "hold"
    && (a.control === "pitch" || a.control === "roll"))) return null;
  const targets = new Set(actions.map(target));
  if (targets.size !== actions.length || captures.some(c =>
    (c.origin.source === origin.source && c.origin.id === origin.id)
    || c.actions.some(a => targets.has(target(a))))) return null;
  const claimed = actions.map(a => ({ ...a }));
  const next = [...captures, { origin, actions: claimed, deferred }];
  return deferred ? result(next, origin, []) : apply(next, origin, claimed);
}

/** Object identity rejects late moves and releases, even for a reused device ID. */
export function move(captures: Captures, origin: Origin, actions: readonly Actuation[]): Result | null {
  const claim = captures.find(c => c.origin === origin);
  if (!claim || claim.deferred || actions.length !== claim.actions.length) return null;
  if (!actions.every((a, i) => valid(a) && (a.kind === "set" || a.kind === "hold")
    && target(a) === target(claim.actions[i])
    && (a.kind === claim.actions[i].kind || target(a) === "ignition"))) return null;
  // One continuous key rotation can leave a latch for spring-loaded START
  // or return to a latch. Release must reflect the current side of the stop.
  if (actions[0].kind !== claim.actions[0].kind) {
    const current = { ...claim, actions: actions.map(a => ({ ...a })) };
    return result(captures.map(c => c === claim ? current : c), origin, actions);
  }
  return result(captures, origin, actions);
}

export function release(captures: Captures, origin: Origin, inside = true): Result | null {
  const claim = captures.find(c => c.origin === origin);
  if (!claim) return null;
  const next = captures.filter(c => c !== claim);
  if (claim.deferred && inside) return apply(next, origin, claim.actions);
  return result(next, origin, releases([claim]));
}

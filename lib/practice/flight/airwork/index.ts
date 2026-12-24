import type { ControlAction, ControlFrame } from "../input";
import { instrumentSeat, panelReading } from "../indications";
import type { SeatSnapshot } from "../interior/seat";
import { createSession, type Evidence, type Model } from "../session";
import { advance, lessonTicks, overDam, reading, sample, type Demand, type Flight, type Sample } from "./flight";

export type Command =
  | { kind: "control"; frame: ControlFrame }
  | { kind: "level" }
  | { kind: "challenge" };

type Intervention = { when: Sample; text: string };
export type World = Readonly<{
  flight: Flight;
  demand: Demand;
  trail: readonly Sample[];
  raised: Sample | null;
  decline: Sample | null;
  response: Intervention | null;
  level: Sample | null;
  stopped: string | null;
}>;

const neutral = (d: Demand) => ({ ...d, pitch: 0, roll: 0 });

function opening(): World {
  const flight = overDam();
  return {
    flight, demand: neutral(flight.controls),
    trail: [sample(flight)], raised: null, decline: null, response: null, level: null, stopped: null,
  };
}

function move(demand: Demand, action: ControlAction): Demand | null {
  if (!action) return null;
  switch (action.kind) {
    case "release":
    case "hold": {
      if (action.control !== "pitch" && action.control !== "roll") return null;
      const value = action.kind === "release" ? 0 : action.value;
      if (!Number.isFinite(value) || Math.abs(value) > 1) return null;
      return { ...demand, [action.control]: value };
    }
    case "trim": {
      if (action.step !== 1 && action.step !== -1) return null;
      return { ...demand, trim: Math.max(-1, Math.min(1, (Math.round(demand.trim * 24) + action.step) / 24)) };
    }
    case "set":
      if (action.control === "throttle" && Number.isFinite(action.value) && action.value >= 0 && action.value <= 1) {
        return { ...demand, drive: action.value };
      }
      if (action.control === "trim" && Number.isFinite(action.value) && Math.abs(action.value) <= 1) {
        return { ...demand, trim: action.value };
      }
      return null;
    case "neutral": return neutral(demand);
    default: return null;
  }
}

const percent = (n: number) => Math.round(n * 100) + "%";
function describe(now: Demand, old: Demand) {
  const changes: string[] = [];
  if (now.pitch !== old.pitch) changes.push(!now.pitch ? "Pitch released" :
    (now.pitch > 0 ? "Pull " : "Push ") + Math.round(Math.abs(now.pitch) * 60) + " mm");
  if (now.roll !== old.roll) changes.push(!now.roll ? "Roll released" : now.roll > 0 ? "Roll right" : "Roll left");
  if (now.drive !== old.drive) changes.push("Throttle " + percent(now.drive));
  if (now.trim !== old.trim) changes.push("Trim " + Math.round(24 * now.trim));
  return changes.join(" · ");
}

function controls(initial: Demand, frame: ControlFrame): Demand | null {
  if (!frame || !["keyboard", "pointer", "touch", "activation"].includes(frame.source)
    || !Array.isArray(frame.actions) || !frame.actions.length || frame.actions.length > 2) return null;
  let current = initial;
  for (const action of frame.actions) {
    const next = move(current, action);
    if (!next) return null;
    current = next;
  }
  return current;
}

function unsupported(world: World, stopped: string) {
  return { world: { ...world, stopped, demand: neutral(world.flight.controls) }, suspend: true, evidence: [
    { source: "session", kind: "limit", entity: stopped } satisfies Evidence,
  ] };
}

export function challengeAvailable(w: Pick<World, "raised" | "level" | "demand">, point: Sample) {
  return !w.raised && !w.level && point.vertical >= 200 && w.demand.trim < 1;
}

function issue(world: World, command: Command) {
  const when = reading(world.flight);
  if (!when) return unsupported(world, "Required instrument unavailable");
  const invalid = () => unsupported(world, "Unsupported control input");
  if (!command) return invalid();
  switch (command.kind) {
    case "control": {
      const demand = controls(world.demand, command.frame);
      if (!demand) return invalid();
      const text = describe(demand, world.demand);
      if (!text) return { world };
      const response = world.decline && !world.response ? { when, text } : world.response;
      return {
        world: { ...world, demand, response },
        evidence: [{ source: "pilot", kind: "control", entity: text, data: {
          observedTick: when.tick, speed: when.speed, altitude: when.altitude, source: command.frame.source,
        } } satisfies Evidence],
      };
    }
    case "level":
      if (world.level) return { world };
      return { world: { ...world, level: when }, evidence: [
        { source: "pilot", kind: "decision", entity: "Marked level-off", data: { observedTick: when.tick } } satisfies Evidence,
      ] };
    case "challenge":
      if (!challengeAvailable(world, when)) return { world };
      return {
        world: { ...world, raised: when, demand: { ...world.demand, trim: 1 } },
        evidence: [
          { source: "pilot", kind: "request", entity: "Requested a higher nose" } satisfies Evidence,
          { source: "coach", kind: "setup", entity: "Trim moved to +24", data: { observedTick: when.tick } } satisfies Evidence,
        ],
      };
    default: return invalid();
  }
}

// A 2 Hz record of the lagged instruments. A trend is descriptive and
// never attributes a cause or a pilot's intention.
export function trend(trail: readonly Sample[]) {
  const before = trail.at(-9);
  return before ? trail.at(-1)!.speed - before.speed : null;
}

function step(world: World) {
  const result = advance(world.flight, world.demand);
  if (result.stop !== null && result.flight === world.flight) {
    const attempted = result.attempted;
    return {
      world: { ...world, stopped: result.stop, demand: neutral(world.flight.controls) }, suspend: true,
      evidence: [{
        source: "aircraft", kind: "limit", entity: result.stop,
        data: { lastTick: world.flight.tick, attemptedSpeedMps: attempted?.airspeedMps ?? null,
          attemptedHeightM: attempted?.positionM[2] ?? null, attemptedPitch: attempted?.pitchDeg ?? null },
      } satisfies Evidence],
    };
  }
  const { flight } = result;
  const stopped = result.stop ?? (flight.tick >= lessonTicks ? "Two-minute exercise boundary" : null);
  const current = sample(flight);
  const trail = flight.tick % 10 === 0 ? [...world.trail, current] : world.trail;
  const falling = !world.decline && flight.tick % 10 === 0
    && current.vertical > 0 && (trend(trail) ?? 0) <= -1.5;
  const evidence: Evidence[] = [];
  if (falling) evidence.push({ source: "aircraft", kind: "trend", entity: "Airspeed decreasing in the climb" });
  if (stopped) evidence.push({ source: "aircraft", kind: "limit", entity: stopped });
  return {
    world: { ...world, flight, trail, decline: falling ? current : world.decline, stopped },
    suspend: !!stopped, evidence,
  };
}

export function model(): Model<World, Command> {
  return {
    scenario: "straight-climb", revision: 1, content: "trainer-a", contentRevision: 1, seed: 62,
    world: opening(),
    release: world => ({ ...world, demand: neutral(world.demand) }),
    change(world, action) {
      if (world.stopped) return { world, suspend: true };
      if (action.source === "pilot") return issue(world, action.command);
      return action.source === "step" ? step(world) : { world };
    },
  };
}

export const start = (run: string) => createSession(run, model());

export function observe(world: World) {
  const { flight, demand, ...record } = world;
  const { systems, tick, weather } = flight;
  const point = reading(flight) ?? record.trail.at(-1)!;
  const indications = panelReading(instrumentSeat(flight.indications));
  const seat: SeatSnapshot | null = indications && {
    tick, weather, indications, pose: point.pose,
    controls: { ...systems.controls, pitch: demand.pitch, roll: demand.roll, trim: demand.trim,
      rudder: 0, brake: 0, ptt: false, parkingBrake: false },
  };
  return { ...record, seat, demand, point };
}

export type View = ReturnType<typeof observe>;

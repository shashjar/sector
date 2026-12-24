// Private decision steps. The host supplies the aligned aircraft, received
// clearance and other traffic. No run-up, transmission or automatic takeoff.
import { clearances } from "../clearances";
import { changeCom, routeCom, startCom } from "../com";
import { field, services, weather } from "../fixtures/localLesson";
import { instrumentSeat, panelReading, startIndications } from "../indications";
import type { SeatSnapshot } from "../interior/seat";
import { stepMs } from "../session";
import { runningSystems } from "../systems";
import { prepareWeather } from "../weather";
import { remainingRunwayM, startTakeoff, stepTakeoff, type Input, type Takeoff } from ".";

export const flights = ["A", "B", "C", "D"] as const;
export type Flight = (typeof flights)[number];
export type Choice = "hold" | "roll" | "rotate" | "reject" | "brake" | "pull" | "ease" | "center";
type Decision = Readonly<{ choice: Choice; before: Takeoff; after: Takeoff }>;
export type Drill = Readonly<{
  flight: Flight;
  plane: Takeoff;
  decisions: readonly Decision[];
  response: string | null;
}>;

const hz = 1000 / stepMs;
const full: Input = { throttle: 1, pitch: 0, brake: 0, rudder: 0 };
const brake: Input = { ...full, throttle: 0, brake: 1, reject: true };
const lineUp = "Skyhawk 734KT, Runway 27, line up and wait.";
const cleared = "Skyhawk 734KT, Runway 27, cleared for takeoff.";
const late = "Skyhawk 734KT, say intentions when able.";

export function beginFlight(flight: Flight): Drill {
  const wind = flight === "D" ? { kind: "directional", fromTrueDeg: 270, speedKt: 5 * 3600 / 1852 } : weather.wind;
  const prepared = prepareWeather({ startUtcSec: 0, issues: [{ tick: 0, conditions: { ...weather, wind } }] });
  if (!prepared.ok) throw new Error(prepared.path);
  const [eastM, northM] = field.points.line27;
  const surface = { eastM, northM, headingTrueDeg: 270, speedMps: 0, pitchDeg: 0, parkingBrake: false };
  const snapshot = { tick: 0, systems: runningSystems(), surface, weather: prepared.timeline[0] };
  const frame = { ...snapshot, motion: { kind: "surface" as const, ...surface, curvatureRadPerM: 0 } };
  const indications = startIndications(frame, changeCom(startCom(), { kind: "mic", com: 2 }));
  const result = startTakeoff({ ...snapshot, indications });
  if (!result.ok) throw new Error(result.reason);
  return { flight, plane: result.state, decisions: [], response: null };
}

function advance(flight: Flight, plane: Takeoff, input: Input) {
  const instruction = flight === "C" ? clearances.lineUp : clearances.takeoff;
  return stepTakeoff(plane, input, {
    authority: { instruction, available: !plane.roll && instruction === clearances.takeoff },
    weather: plane.weather, traffic: "clear",
    throttleLimit: flight === "B" && plane.tick >= 4 * hz ? 0.25 : 1,
  });
}

function disputed(plane: Takeoff) {
  const { roll } = plane;
  return roll && (roll.permission !== "takeoff" || roll.traffic !== "clear" || roll.configuration.length > 0);
}

function interval(plane: Takeoff) {
  if (plane.rejected) return 30; // Idle with braking, bounded by actual rest or a model limit.
  if (plane.release) return 5;
  const sec = plane.tick / hz;
  if (sec < 12) return 4;
  if (sec < 14) return 2;
  if (sec < 17) return 3;
  if (sec < 20) return 1;
  return plane.motion.kind === "surface" && plane.motion.surface.speedMps < 30 ? 10 : 1;
}

type Phase = NonNullable<Takeoff["end"]>["kind"] | "held" | "braking" | "disputed" | "complete" | "climb" | "rolling" | "aligned";
export function phase({ plane, decisions }: Drill): Phase {
  if (plane.end) return plane.end.kind;
  if (decisions.at(-1)?.choice === "hold") return "held";
  if (plane.rejected) return "braking";
  if (disputed(plane)) return "disputed";
  if (plane.release) return plane.tick - plane.release.tick >= 20 * hz ? "complete" : "climb";
  return plane.roll ? "rolling" : "aligned";
}

function choices(d: Drill): readonly Choice[] {
  switch (phase(d)) {
    case "aligned": return ["hold", "roll"];
    case "disputed": return ["reject"];
    case "rolling": return ["reject", "roll", "rotate"];
    case "braking": return ["brake"];
    case "climb": return ["center", "ease", "pull"];
    default: return [];
  }
}

function command(choice: Choice): Input {
  switch (choice) {
    case "reject":
    case "brake": return brake;
    case "hold": return { ...full, throttle: 0, brake: 1 };
    case "rotate":
    case "pull": return { ...full, pitch: 1 };
    case "ease": return { ...full, pitch: 0.65 };
    default: return full;
  }
}

/** Only one deliberate decision runs. No timers, held inputs or ambient
 * progress. Break the interval at actual release, dispute, stop or limit. */
export function decide(d: Drill, choice: Choice): Drill {
  if (!choices(d).includes(choice)) return d;
  const before = d.plane;
  const input = command(choice);
  const duration = choice === "reject" ? 2 : interval(before);
  let { plane, response } = d;
  for (let i = 0; i < duration * hz; i++) {
    plane = advance(d.flight, plane, input);
    if (plane.end || (!before.release && plane.release) || (!before.roll && disputed(plane))) break;
    if (plane.rejected && plane.tick + 1 - plane.rejected.tick === 2 * hz) {
      // Already received in this fixed, continuously tuned fixture. Only a
      // caption. No request for focus, button change, authority or control.
      const paths = routeCom(plane.indications.stack.com).receive;
      if (paths.some(p => p.channelKHz === services.tower.channelKHz)) response = late;
    }
  }
  return { flight: d.flight, plane, response, decisions: [...d.decisions, { choice, before, after: plane }] };
}

export function observeFlight(d: Drill) {
  const { plane, response } = d;
  const { tick, input, motion: m, systems } = plane;
  const instruments = instrumentSeat(plane.indications);
  const indications = panelReading(instruments);
  const pose = m.kind === "surface"
    ? { ...m.surface, positionM: [m.surface.eastM, m.surface.northM, 0] as const, bankDeg: 0 }
    : m.air;
  const seat: SeatSnapshot | null = indications && {
    tick, weather: plane.weather,
    pose: { positionM: pose.positionM, headingTrueDeg: pose.headingTrueDeg, pitchDeg: pose.pitchDeg, bankDeg: pose.bankDeg },
    controls: {
      ...systems.controls, parkingBrake: m.kind === "surface" && m.surface.parkingBrake,
      pitch: input.pitch, roll: 0, rudder: input.rudder, brake: input.brake, trim: 0, ptt: false,
    },
    indications,
  };
  return {
    flight: d.flight, phase: phase(d), choices: choices(d), interval: interval(plane), seconds: tick / hz, seat,
    readings: instruments.readings, pitotAvailable: instruments.pitotAvailable,
    request: input.throttle, lever: systems.controls.throttle, brake: input.brake, pull: input.pitch,
    tower: response ?? (d.flight === "C" ? lineUp : cleared),
    remainingM: m.kind === "surface" ? remainingRunwayM(m.surface) : null,
    reason: plane.end?.reason, wind: plane.weather.report.wind,
    prior: d.decisions.slice(-3).map(({ before }) => {
      const { readings, pitotAvailable } = instrumentSeat(before.indications);
      const { airspeedKt, rpm, verticalFpm } = readings;
      return { seconds: before.tick / hz, airspeedKt, pitotAvailable, rpm, verticalFpm };
    }),
  } as const;
}

// Only at review, branch from the learner's own reduced-power decision.
// Compare one exact start, weather and throttle limit. Both branches still
// use the model, so neither result can be inferred from an input alone.
export function compare(d: Drill) {
  if (choices(d).length || d.flight !== "B") return null;
  const rolling = d.decisions.filter(({ before }) => !before.rejected && before.power.applied < before.power.requested);
  const at = rolling.find(c => c.choice === "reject") ?? rolling.find(c => c.before.tick === 12 * hz) ?? rolling[0];
  if (!at) return null;
  const { before } = at;
  if (before.motion.kind !== "surface") return null;
  function run(input: Input) {
    let plane = before;
    for (let i = 0; i < 100 * hz && !plane.end && !plane.release; i++) plane = advance(d.flight, plane, input);
    if (plane.motion.kind !== "surface" || (plane.end?.kind !== "overrun" && plane.end?.kind !== "stopped")) return null;
    return { kind: plane.end.kind, remainingM: remainingRunwayM(plane.motion.surface), seconds: plane.tick / hz };
  }
  return {
    seconds: before.tick / hz, speedMps: before.motion.surface.speedMps,
    remainingM: remainingRunwayM(before.motion.surface),
    reject: run(brake), continue: run({ ...full, pitch: 1 }),
  };
}

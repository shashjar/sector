import { field, instructions, localLesson, services, start, traffic, trainer, type Place } from "../fixtures/localLesson";
import { freeze, type Immutable } from "../fixtures/localLesson/freeze";
import { stepMs } from "../session";
import { manifest, plainData, type Manifest } from "./schema";

type Route = keyof Manifest["routes"];
export type Lesson = Immutable<Manifest>;
type Problem = { ok: false; path: string; diagnostic: string; returnTo: "/practice" };
type Loaded = { ok: true; lesson: Lesson; field: typeof field; trainer: typeof trainer };

function problem(path: string, diagnostic: string): Problem {
  return { ok: false, path, diagnostic, returnTo: "/practice" };
}

const endpoints: Record<Route, [Place, Place]> = {
  normal: ["park", "b"], holdBefore18: ["park", "west"], afterHold: ["west", "b"],
  charlieStop: ["park", "c"], lineUp: ["b", "line27"],
  delta: ["rollout", "park"], echo: ["rollout", "park"],
};

function checkRoutes(lesson: Manifest) {
  // The complete flight returns to its start. Each individual leg has a
  // finite trace with no repeated node. Retry is a session fork, never an edge.
  for (const name of Object.keys(endpoints) as Route[]) {
    const [from, to] = endpoints[name];
    const path = "routes." + name;
    const seen = new Set<Place>([from]);
    let at = from;
    for (const [i, link] of lesson.routes[name].entries()) {
      const edge = field.links[link];
      if (seen.has(edge.to)) return problem(path + "." + i, "Route revisits " + edge.to + ".");
      if (edge.from !== at) return problem(path + "." + i, "Disconnected link. Expected a link from " + at + ".");
      seen.add(edge.to);
      at = edge.to;
    }
    if (at !== to) return problem(path, "Route must reach " + to + ".");
    if ((name === "delta" && !seen.has("dClear")) || (name === "echo" && !seen.has("eClear"))) {
      return problem(path, "The return must clear the runway via the named exit.");
    }
  }
  for (const [name, point] of Object.entries(lesson.checkpoints)) {
    if (point !== localLesson.checkpoints[name as keyof Manifest["checkpoints"]]) {
      return problem("checkpoints." + name, "Checkpoint is outside its approved leg.");
    }
  }
  for (const [i, point] of lesson.flight.entries()) {
    if (point !== localLesson.flight[i]) return problem("flight." + i, "Unsupported airborne checkpoint order.");
  }
}

function checkInstructions({ ground, start }: Manifest) {
  if (ground.aircraft !== start.aircraft || ground.service !== "ground") {
    return problem("ground", "Ground instructions must address the pilot aircraft on Ground.");
  }
  const seen = new Set<string>();
  for (const [i, row] of ground.instructions.entries()) {
    const path = "ground.instructions." + i;
    if (seen.has(row.revision)) return problem(path, "Duplicate Ground revision.");
    const expected = instructions.find(item => item.revision === row.revision);
    if (!expected || expected.replaces !== row.replaces || (row.replaces && !seen.has(row.replaces))) {
      return problem(path, "Missing or invalid predecessor for Ground amendment.");
    }
    seen.add(row.revision);
    if (row.route !== expected.route || row.crossing !== expected.crossing || row.hold !== expected.hold
      || row.trigger?.link !== expected.trigger?.link) {
      return problem(path, "Route, crossing, hold or trigger disagrees with this Ground revision.");
    }
    if (!row.trigger) continue;

    // A turn must still be ahead after noticing the amendment, one tick of
    // sampling and braking. The Alpha stop is measured to the datum at west.
    const { link, xM } = row.trigger;
    const edge = field.links[link];
    const { taxiMps: v, coastMps2, brakeMps2 } = trainer.surface;
    const stop = xM + v * (5 + stepMs / 1000) + v ** 2 / (2 * (coastMps2 + brakeMps2));
    const charlie = link === "fork";
    if (xM < field.points[edge.from][0] || stop + (charlie ? trainer.noseM : 0) >= field.points[edge.to][0]
      || (charlie && xM - trainer.tailM <= field.holds.a18e.line[0])) {
      return problem(path + ".trigger", "Amendment outside its segment or insufficient stopping room.");
    }
  }
}

function checkLesson(lesson: Manifest) {
  const { departure, landing, weather, traffic: [other] } = lesson;
  if (departure !== field.pattern.runway || landing !== departure || weather.runway !== landing) {
    return problem("departure", "Departure, landing and broadcast must agree on Runway 27.");
  }
  for (const name of Object.keys(services) as (keyof typeof services)[]) {
    const service = lesson.services[name];
    if (service.station !== services[name].station || service.channelKHz !== services[name].channelKHz) {
      return problem("services." + name, "Wrong station or channel for this field revision.");
    }
  }
  if (lesson.start.place !== start.place) return problem("start.place", "The parked start requires West ramp.");
  if (lesson.start.aircraft !== start.aircraft || lesson.start.callsign !== start.callsign
    || other.aircraft !== traffic[0].aircraft || other.callsign !== traffic[0].callsign) {
    return problem("traffic", "Use the two distinct aircraft IDs and callsigns assigned to this lesson.");
  }
  const [x, y, z] = other.positionM;
  const [west, south, east, north] = field.runupPad;
  if (z !== 0 || x - trainer.halfSpanM < west || x + trainer.halfSpanM > east
    || y - trainer.tailM < south || y + trainer.noseM > north
    || Math.abs(x - field.points.runup[0]) <= field.taxiwayWidthM / 2 + trainer.halfSpanM) {
    return problem("traffic.0.positionM", "Place the whole parked aircraft on the pad clear of Bravo.");
  }
  if (new Set(lesson.evidence).size !== lesson.evidence.length) {
    return problem("evidence", "A duplicate evidence reference leaves a required source missing.");
  }
  return checkRoutes(lesson) ?? checkInstructions(lesson);
}

/** Parse the entire local manifest before exposing any part of a lesson.
 * Diagnostics are for authors. On failure offer All practice, never another lesson. */
export function loadScenario(input: unknown): Problem | Loaded {
  try {
    if (!plainData(input)) return problem("lesson", "Expected bounded data without accessors, cycles or executable values.");
    const result = manifest.safeParse(input);
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue.path.join(".") || "lesson";
      if (["scenario", "revision", "content", "contentRevision", "trainer", "trainerRevision"].includes(path)) {
        return problem(path, "Unsupported field, lesson or trainer revision.");
      }
      if (issue.code === "unrecognized_keys") return problem(path, "Unknown property in lesson data.");
      if (issue.code === "invalid_type") return problem(path, "Missing or invalid " + issue.expected + ".");
      return problem(path, "Unsupported value or size for this lesson revision.");
    }
    return checkLesson(result.data) ?? { ok: true, lesson: freeze(result.data), field, trainer };
  } catch {
    return problem("lesson", "Cannot inspect this lesson safely.");
  }
}

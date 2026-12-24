import { field, start, trainer } from "../fixtures/localLesson";
import type { Runway } from "../ground-route/measure";
import type { Neighbors } from "../neighbors";
import type { Pose } from "../projection";

type Footprint = Pick<Pose, "positionM" | "headingTrueDeg">;
export type Observer = Readonly<{
  tick: number; pose: Pose; onGround: boolean;
  // An explicit use check by the scenario, never inferred from a radio call.
  checking?: Runway;
}>;
type Contact = "outside" | "overlap" | "edge" | "unknown";

// Separating axes of two rectangles. Shift the seat datum to the center
// of the actual 8.2 x 10.8 m footprint. An axis-aligned bounding box alone
// can overstate occupancy near a corner. A touch still withholds clearance.
export function contact(p: Footprint, runway: Runway): Contact {
  const { positionM, headingTrueDeg: h } = p;
  if (!Array.isArray(positionM) || positionM.length !== 3
    || ![positionM[0], positionM[1], positionM[2], h].every(Number.isFinite)
    || positionM[2] < 0 || h < 0 || h >= 360 || !["18", "27"].includes(runway)) return "unknown";
  const [x, y, z] = positionM;
  if (z > 0) return "outside";
  const [w, s, e, n] = field.strips[runway === "27" ? "p27" : "p18"].protected;
  const a = h * Math.PI / 180, f = Math.sin(a), g = Math.cos(a);
  const d = (trainer.noseM - trainer.tailM) / 2;
  const dx = x + f * d - (w + e) / 2, dy = y + g * d - (s + n) / 2;
  const l = (trainer.noseM + trainer.tailM) / 2, r = trainer.halfSpanM;
  const halfW = (e - w) / 2, halfH = (n - s) / 2;
  const depth = Math.min(
    halfW + Math.abs(f) * l + Math.abs(g) * r - Math.abs(dx),
    halfH + Math.abs(g) * l + Math.abs(f) * r - Math.abs(dy),
    l + Math.abs(f) * halfW + Math.abs(g) * halfH - Math.abs(dx * f + dy * g),
    r + Math.abs(g) * halfW + Math.abs(f) * halfH - Math.abs(dx * g - dy * f),
  );
  return depth < -1e-8 ? "outside" : depth > 1e-8 ? "overlap" : "edge";
}

/** Controller and detached review only. Sample every committed tick. No
 * reports, intention inferred from speech, visual flags or cached occupancy.
 * A final check can conflict without two aircraft being on the pavement. */
export function protection(traffic: Neighbors, own: Observer) {
  const valid = traffic.tick === own.tick && Number.isSafeInteger(own.tick)
    && own.tick >= traffic.origin && traffic.tracks.length === 2;
  function inspect(runway: Runway) {
    const overlap: string[] = [], touching: string[] = [];
    let unknown = !valid;
    function check(who: string, status: Contact) {
      if (status === "overlap") overlap.push(who);
      if (status === "edge") touching.push(who);
      if (status === "unknown") unknown = true;
    }
    if (valid) {
      const self = contact(own.pose, runway);
      if (self === "unknown" || typeof own.onGround !== "boolean" || (own.onGround && own.pose.positionM[2] !== 0)) {
        unknown = true;
      } else if (own.onGround) check(start.callsign, self);
      for (const track of traffic.tracks) check(track.callsign, contact(track, runway));
    }
    const occupants = [...overlap, ...touching];
    const conflict = occupants.length > 1 ? "simultaneous" as const :
      own.checking === runway && occupants.some(id => id !== start.callsign) ? "demand" as const : null;
    return { runway, overlap, touching, unknown, conflict } as const;
  }
  return { tick: own.tick, "18": inspect("18"), "27": inspect("27") } as const;
}

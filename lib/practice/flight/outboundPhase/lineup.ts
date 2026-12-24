import { field, trainer } from "../fixtures/localLesson";
import { onTaxiway, contact } from "../ground-route/measure";
import { stepSurface, surfaceAt, sweptBounds, type SurfaceControls, type SurfaceState, type SurfaceSweep } from "../surface";

const strip = field.strips.p27;
const [west, east] = strip.ends;
const heading = east.courseTrueDeg;
const half = strip.widthM / 2;
const cornerX = field.points.b[0] - field.taxiwayWidthM / 2;
const reach = Math.hypot(trainer.tailM, trainer.halfSpanM);

// A footprint can be across two pavements at once. For the inside corner,
// separate the whole moving rectangle from x < 872 AND y < −15. A positive
// normal to the trainer's side at the start of the sweep is sufficient.
// Bound every point's travel by translation plus rotation over this tick.
function paved(sweep: SurfaceSweep, box: ReturnType<typeof sweptBounds>) {
  if (box[0] <= west.threshold[0] || box[2] >= east.threshold[0] || box[3] >= half) return false;
  if (onTaxiway(box, "B") || box[1] > -half) return true;
  if (box[2] > cornerX + field.taxiwayWidthM) return false;
  const h = sweep.start.headingTrueDeg * Math.PI / 180;
  const nx = Math.cos(h), ny = -Math.sin(h);
  const margin = sweep.distanceM * (1 + reach * Math.abs(sweep.curvatureRadPerM));
  return nx >= 0 && ny >= 0 && surfaceAt(sweep, 0).corners.every(([x, y]) =>
    nx * (x - cornerX) + ny * (y + half) > margin);
}

// A requested left pedal starts here. Release it when facing west, never
// nudge toward the tangent, the runway center or a preferred stop point.
function steer(p: SurfaceState, c: SurfaceControls, turning: boolean) {
  const controls = turning ? { ...c, rudder: -1 } : c;
  const full = stepSurface(p, controls);
  if (!full.ok) return null;
  const one = { surface: full.state, turning, pieces: [full.sweep] };
  if (!turning || !full.sweep.distanceM) return one;
  const { curvatureRadPerM, durationSec, distanceM, accelerationMps2 } = full.sweep;
  const degrees = (p.headingTrueDeg - heading + 360) % 360;
  const arcM = degrees * Math.PI / 180 / -curvatureRadPerM;
  if (arcM > distanceM && full.state.headingTrueDeg !== heading) return one;
  if (full.state.headingTrueDeg === heading) return { ...one, turning: false };
  const speed = Math.sqrt(Math.max(0, p.speedMps ** 2 + 2 * accelerationMps2 * arcM));
  const fraction = 2 * arcM / (p.speedMps + speed) / durationSec;
  const arc = stepSurface(p, controls, fraction);
  if (!arc.ok || arc.state.headingTrueDeg !== heading) return null;
  const tail = stepSurface(arc.state, { ...c, rudder: 0 }, 1 - fraction);
  return tail.ok ? { surface: tail.state, turning: false, pieces: [arc.sweep, tail.sweep] } : null;
}

export function canTurn(p: SurfaceState) {
  return p.headingTrueDeg <= 45 || p.headingTrueDeg > heading;
}

export function lineup(p: SurfaceState, c: SurfaceControls, turn: boolean) {
  const motion = steer(p, c, turn);
  if (!motion) return null;
  const { surface, pieces } = motion;
  let contact27 = false, pavement = true;
  for (const sweep of pieces) {
    const box = sweptBounds(sweep);
    contact27 ||= contact(box, "27") !== "clear";
    pavement &&= paved(sweep, box);
  }
  const aligned = surface.speedMps === 0 && surface.headingTrueDeg === heading
    && Math.abs(surface.northM) + trainer.halfSpanM < half;
  return {
    surface, contact27, aligned, turning: motion.turning, curvatureRadPerM: pieces.at(-1)!.curvatureRadPerM,
    limit: !pavement ? "Outside the supported Bravo entry. Review the turn and pavement."
      : surface.speedMps > trainer.surface.taxiMps ? "Entry exceeded the 4 m/s exercise range." : null,
  };
}

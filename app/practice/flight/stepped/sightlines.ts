import type { Region } from "../outside/Region";
import { Mesh, PerspectiveCamera, Scene } from "three";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { setCabinCamera, setCamera, viewport } from "@/lib/practice/flight/projection";
import type { Scan, Targets } from "@/lib/practice/flight/trafficView";
import { sightLimit } from "@/lib/practice/flight/weather";
import { installCabin } from "../interior/assembly";
import type { FocusView } from "../interior/OutsideFocus";
import { clockPosition, describe } from "../outside/describe";
import { createShell } from "../outside/shell";
import { createOutside } from "../outside/world";
import { trafficLayer } from "../trafficView/layer";

// Cues can be sparse or inconclusive. Even the existence, direction or
// number of blocked targets must not be announced.
export function trafficText(scan: Scan | null) {
  if (!scan) return "Traffic view unavailable.";
  return scan.pair.flatMap(({ cue, relativeDeg }) => cue ? [clockPosition(relativeDeg) + " · " + cue] : [])
    .join(" ") || "No distinct aircraft shape in this view.";
}

/** Reuse the actual cabin and first-solid tests without drawing a frame.
 * There is deliberately no Sight provider, visual credit or review mode. */
export function sightlines(region?: Region) {
  const camera = new PerspectiveCamera(), cabin = new PerspectiveCamera();
  const shell = createShell({ backing: false });
  const interior = new Scene().add(shell);
  let deck: ReturnType<typeof installCabin> | undefined;
  let outside: ReturnType<typeof createOutside> | undefined;
  let traffic: ReturnType<typeof trafficLayer> | undefined;
  let report = "";

  function read(seat: SeatSnapshot, { look, magnification }: FocusView, width: number, height: number, targets?: Targets) {
    const { weather, pose } = seat;
    const area = viewport(width, height);
    area.focal *= magnification;
    setCamera(camera, pose, look, area);
    setCabinCamera(cabin, look, area);
    if (weather.view.kind !== "daylight" || weather.view.rangeM <= 0
      || sightLimit(weather, 0, camera.position.y, camera.position.y) !== "possible") {
      return "Outside description unavailable in these conditions.";
    }
    if (!deck) {
      deck = installCabin(interior);
      interior.traverse(part => {
        if (part instanceof Mesh && !part.geometry.boundingBox) part.geometry.computeBoundingBox();
      });
    }
    const frame = { ...seat, look };
    deck.update(frame);
    interior.updateMatrixWorld();
    const field = describe(weather, area, camera, cabin, interior, false, pose.headingTrueDeg, region);
    if (!targets) return field;
    outside ??= createOutside(region);
    traffic ??= trafficLayer((_, sample) => { report = trafficText(sample); });
    outside.update(weather);
    report = "";
    traffic.update({ ...frame, targets }, { camera, cabin, area, interior, outside });
    return field + " " + report;
  }
  function dispose() {
    traffic?.dispose();
    deck?.dispose();
    outside?.dispose();
    shell.geometry.dispose();
    shell.material.dispose();
    interior.clear();
  }
  return { read, dispose };
}

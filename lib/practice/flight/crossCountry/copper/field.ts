// Fictional Copper Lake. All offsets in metres, east/north. The map and
// aircraft use Alder Bend ENU throughout. Both level fields share a datum.
import { field, type Point } from "../../fixtures/localLesson";
import { freeze } from "../../fixtures/localLesson/freeze";

export const services = freeze({
  atis: { station: "Copper Lake ATIS", channelKHz: 125325 },
  tower: { station: "Copper Lake Tower", channelKHz: 118650 },
  ground: { station: "Copper Lake Ground", channelKHz: 121950 },
});

const nm = 1852;
export const origin = freeze([-4 * nm, -17 * nm] as const);
export function globalPoint([x, y]: Point): Point {
  return [origin[0] + x, origin[1] + y];
}
export function localPoint([x, y]: Point): Point {
  return [x - origin[0], y - origin[1]];
}

const millLocal = [-3 * nm, -4 * nm] as const;
export const mill = freeze(globalPoint(millLocal));

// Geometry below is field-local. One physical strip with the same surveyed
// layout as the Trainer A 27 lesson. No crossing runway, no through taxiway.
export const copperField = freeze({
  id: "copper-lake", elevationFtMsl: 100, variationEastDeg: 3,
  strip: field.strips.p27, pattern: field.pattern,
  lima: {
    widthM: 16, radiusM: 20,
    entry: [-440, 0], center: [-440, -20], out: [-460, -20],
    hold: [-460, -60], clear: [-460, -80], stand: [-460, -220],
    exitSign: { point: [-395, -24], facingTrueDeg: 90 },
    runwaySign: { point: [-474, -60], facingTrueDeg: 180 },
  },
  apron: [-525, -250, -395, -165],
  hangar: { bounds: [-500, -310, -420, -270], heightM: 10 },
  landmarks: {
    mill: millLocal, windsock: [210, -125],
    lake: { center: [300, 1250], radii: [1730, 740] },
  },
});

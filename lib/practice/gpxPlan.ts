import { maxPlan } from "./gpx";
import { pointTitle, routeIssue, type Checkpoint } from "./route";

function escapeName(value: string) {
  // Keep valid supplementary characters but replace lone surrogates and
  // non-XML controls before escaping the contents of a GPX name element.
  return value.replace(/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "\uFFFD")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** GPX 1.1 rte for comparison with an instructor. Keep notes, altitudes
 * and other personal information out of the route file. */
export function studyRouteGpx(points: Checkpoint[]) {
  if (points.length < 2 || points.length > maxPlan) throw new Error("Use 2 to 200 points for a study route.");
  const error = routeIssue(points);
  if (error) throw new Error(error);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Sector">',
    "  <rte>",
    "    <name>Sector study route</name>",
    "    <desc>For debrief only. Chart edition unverified. Do not use for navigation.</desc>",
  ];
  for (const [index, point] of points.entries()) {
    const [lon, lat] = point.position;
    // longitudeType in GPX includes −180 but excludes +180. A point just
    // west of the date line may round up to the excluded endpoint.
    const longitude = lon.toFixed(7);
    const x = longitude === "180.0000000" ? "-180.0000000" : longitude;
    const name = escapeName(pointTitle(point, index));
    lines.push('    <rtept lat="' + lat.toFixed(7) + '" lon="' + x + '"><name>' + name + "</name></rtept>");
  }
  lines.push("  </rte>", "</gpx>", "");
  return lines.join("\n");
}

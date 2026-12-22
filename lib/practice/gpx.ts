import type { LonLat } from "../airspace";
import { planLegs, type Flight, type PlanPoint, type Sample } from "./debrief";

const maxBytes = 5 * 1024 * 1024;
const maxSamples = 20_000;
export const maxPlan = 200;
export const limits = "UTF-8 GPX 1.0 or 1.1 · 5 MiB per file · 20,000 track points · 200 route points";

export async function readGpx(file: File) {
  if (!/\.gpx$/i.test(file.name)) throw new Error("Choose a .gpx file.");
  if (file.size > maxBytes) throw new Error("This file is over 5 MiB. Export a shorter lesson and try again.");
  if (!file.size) throw new Error("This GPX file is empty.");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error("Unable to read this file. Choose a UTF-8 GPX export.");
  }
  // Reject document type declarations, entities and stylesheet processing
  // before invoking the XML parser. Never attach imported nodes to the page.
  if (/<!\s*(?:DOCTYPE|ENTITY)|<\?xml-stylesheet/i.test(text)) {
    throw new Error("Choose plain GPX without document types, custom entities or stylesheets.");
  }
  let tags = 0;
  for (const character of text) {
    if (character === "<" && ++tags > 200_000) throw new Error("Too many XML elements. Export a shorter lesson.");
  }
  const doc = new DOMParser().parseFromString(text, "application/xml");
  const root = doc.documentElement;
  if (root.localName !== "gpx" || doc.getElementsByTagName("parsererror").length) {
    throw new Error("Unable to parse GPX. Check that the complete file was exported.");
  }
  const version = root.getAttribute("version");
  if ((version !== "1.1" && version !== "1.0") ||
      (root.namespaceURI && root.namespaceURI !== "http://www.topografix.com/GPX/" + version.replace(".", "/"))) {
    throw new Error("Choose a GPX 1.0 or 1.1 file.");
  }
  return root;
}

/** Only standard direct children count. Vendor extensions can contain other
 * points, routes, timestamps and URLs that are not recorded GPX samples. */
function children(node: Element, key: string) {
  return Array.from(node.children).filter((el) => el.localName === key && el.namespaceURI === node.namespaceURI);
}

function value(node: Element, key: string) {
  const found = children(node, key);
  if (found.length > 1 || found[0]?.childElementCount) throw new Error(`Expected one plain GPX ${key} value.`);
  return found[0]?.textContent?.trim();
}

export function decimal(text: string | null, label: string) {
  const raw = text?.trim();
  if (!raw || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw) || !Number.isFinite(Number(raw))) {
    throw new Error(`Check the ${label}. A decimal number is required.`);
  }
  return Number(raw);
}

function position(node: Element, label: string): LonLat {
  const lat = decimal(node.getAttribute("lat"), label + " latitude");
  const lon = decimal(node.getAttribute("lon"), label + " longitude");
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error(`Coordinates out of range at ${label}.`);
  return [lon, lat];
}

// Parse explicit offsets only. Date.parse alone also accepts rolled-over
// dates and interprets timestamps without an offset in the viewer's zone.
export function parseTime(text: string | undefined, label: string) {
  if (text === undefined) return null;
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.exec(text);
  const time = Date.parse(text);
  if (match && Number.isFinite(time)) {
    const year = Number(match[1]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const lastDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(match[2]) - 1];
    if (Number(match[3]) <= lastDay) return time;
  }
  throw new Error(`Invalid timestamp at ${label}. Use ISO times with Z or a UTC offset.`);
}

export function readPlan(root: Element): PlanPoint[] {
  const routes = children(root, "rte");
  if (routes.length !== 1) throw new Error("Choose a file with one planned GPX route (rte).");
  const points = children(routes[0], "rtept");
  if (points.length < 2 || points.length > maxPlan) throw new Error("Use 2 to 200 points in the planned route.");
  const plan = points.map((point, i) => ({
    position: position(point, `route point ${i + 1}`),
    name: value(point, "name")?.slice(0, 60) || `Point ${i + 1}`,
  }));
  planLegs(plan);
  return plan;
}

export function readFlight(root: Element): Flight {
  const tracks = children(root, "trk");
  if (tracks.length !== 1) throw new Error("Choose a GPX file with one recorded track (trk). Multiple segments are supported.");
  const samples: Sample[] = [];
  let count = 0, skipped = 0;
  for (const segment of children(tracks[0], "trkseg")) {
    let breakBefore: string | undefined = samples.length ? "New track segment" : undefined;
    for (const point of children(segment, "trkpt")) {
      if (++count > maxSamples) throw new Error("This track exceeds 20,000 points. Export a shorter lesson.");
      if (value(point, "fix") === "none") {
        breakBefore = "GPS fix missing";
        skipped++;
        continue;
      }
      const label = `track point ${count}`;
      const ele = value(point, "ele");
      const elevationM = ele === undefined ? null : decimal(ele, label + " elevation");
      if (elevationM !== null && !Number.isFinite(elevationM / 0.3048)) throw new Error(`Elevation out of range at ${label}.`);
      samples.push({
        position: position(point, label), elevationM, time: parseTime(value(point, "time"), label), breakBefore,
      });
      breakBefore = undefined;
    }
  }
  if (samples.length < 2) throw new Error("This track needs at least two usable points (trkpt).");
  const plan = children(root, "rte").length ? readPlan(root) : [];
  return { samples, skipped, plan };
}

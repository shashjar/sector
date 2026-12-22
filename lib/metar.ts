/**
 * Aviation weather.
 *
 * NOAA's Aviation Weather Center publishes METARs already decoded — cloud
 * layers, wind, visibility, present weather, and usually the flight category
 * itself.
 */

export type FlightCategory = "VFR" | "MVFR" | "IFR" | "LIFR" | "UNKNOWN";

export const LOOKBACK_HOURS = 3;
// Hourly reports have missed a cycle after 75 minutes.
const STALE_AFTER_MS = 75 * 60_000;

export function observationFreshness(observedAt: number, now: number) {
  const age = now - observedAt;
  if (!Number.isFinite(age) || age < 0 || age > LOOKBACK_HOURS * 3_600_000) {
    return "expired";
  }
  return age > STALE_AFTER_MS ? "stale" : "current";
}

export interface CloudLayer {
  /** FEW, SCT, BKN, OVC, CLR, SKC, OVX. */
  cover: string;
  /** Feet above ground. Null for clear skies and for layers of unknown height. */
  baseFt: number | null;
}

export interface Observation {
  icao: string;
  /** Epoch milliseconds. */
  observedAt: number;
  raw: string;
  tempC: number | null;
  dewpointC: number | null;
  /** Degrees true. METAR wind is true-referenced; a tower reads it magnetic. */
  windDirDeg: number | null;
  windSpeedKt: number | null;
  windGustKt: number | null;
  visibilitySm: number | null;
  /** Feet AGL. Null for both open skies and unknown ceilings. */
  ceilingFt: number | null;
  clouds: CloudLayer[];
  altimeterInHg: number | null;
  category: FlightCategory;
  /** Present weather as reported: "-RA BR". Null when nothing is happening. */
  wxString: string | null;
}

/** One entry from the Aviation Weather Center's JSON. Everything is optional. */
export interface RawMetar {
  icaoId?: string;
  obsTime?: number;
  rawOb?: string;
  temp?: number | null;
  dewp?: number | null;
  wdir?: number | string | null;
  wspd?: number | null;
  wgst?: number | null;
  visib?: number | string | null;
  altim?: number | null;
  fltCat?: string | null;
  wxString?: string | null;
  cover?: string | null;
  clouds?: { cover?: string; base?: number | null }[] | null;
}

/** Hectopascals to inches of mercury. US altimeter settings are inHg. */
const HPA_PER_INHG = 33.86389;

const CEILING_COVERS = new Set(["BKN", "OVC", "OVX", "VV"]);

const finite = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/**
 * Visibility as reported, in statute miles.
 *
 * The field is a number for most stations and a string for the rest: "10+"
 * means ten or more, and low visibilities arrive as fractions — "1/2", "1 1/2".
 */
export function parseVisibility(value: number | string | null | undefined): number | null {
  if (typeof value === "number") return value >= 0 ? finite(value) : null;
  if (typeof value !== "string") return null;

  const text = value.trim();
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (fraction) {
    return finite(Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]));
  }
  return /^(?:\d+|\d*\.\d+)\+?$/.test(text) ? finite(parseFloat(text)) : null;
}

/**
 * The ceiling: the lowest broken, overcast, or obscured layer.
 */
export function ceilingFrom(clouds: CloudLayer[]): number | null {
  let lowest: number | null = null;
  for (const { cover, baseFt } of clouds) {
    if (!CEILING_COVERS.has(cover.toUpperCase())) continue;
    if (baseFt === null || baseFt < 0) return null;
    lowest = lowest === null ? baseFt : Math.min(lowest, baseFt);
  }
  return lowest;
}

/** Interpret a null ceiling only when the report accounts for the sky. */
export function skyWithoutCeiling(clouds: CloudLayer[]) {
  if (clouds.length === 0) return "unknown";
  if (clouds.every(({ cover }) => cover === "CLR" || cover === "SKC")) return "clear";
  if (clouds.every(({ cover }) => cover === "FEW" || cover === "SCT")) return "no ceiling";
  return "unknown";
}

/**
 * Flight category from ceiling and visibility.
 */
export function categoryFrom(
  ceilingFt: number | null,
  visibilitySm: number | null,
  clouds: CloudLayer[] = [],
): FlightCategory {
  if (visibilitySm === null || !Number.isFinite(visibilitySm) || visibilitySm < 0) return "UNKNOWN";
  if (ceilingFt === null && skyWithoutCeiling(clouds) === "unknown") return "UNKNOWN";

  const ceiling = ceilingFt ?? Infinity;
  if (ceiling < 500 || visibilitySm < 1) return "LIFR";
  if (ceiling < 1000 || visibilitySm < 3) return "IFR";
  if (ceiling <= 3000 || visibilitySm <= 5) return "MVFR";
  return "VFR";
}

function isFlightCategory(value: unknown): value is FlightCategory {
  return (
    value === "VFR" || value === "MVFR" || value === "IFR" || value === "LIFR"
  );
}

/** Convert one upstream record, or reject it if it has no identity or time. */
export function normalizeObservation(raw: RawMetar): Observation | null {
  const icao = typeof raw?.icaoId === "string" ? raw.icaoId.trim() : "";
  if (!icao) return null;
  const obsTime = finite(raw.obsTime);
  if (obsTime === null) return null;

  // AWC puts SKC/CLR in the top-level cover field with an empty layer list.
  const layers = Array.isArray(raw.clouds) && raw.clouds.length ? raw.clouds : [];
  const clouds: CloudLayer[] = layers.map((layer) => ({
    cover: typeof layer?.cover === "string" ? layer.cover.trim().toUpperCase() : "",
    baseFt: finite(layer?.base),
  }));
  if (clouds.length === 0 && typeof raw.cover === "string") {
    clouds.push({ cover: raw.cover.trim().toUpperCase(), baseFt: null });
  }

  const ceilingFt = ceilingFrom(clouds);
  const visibilitySm = parseVisibility(raw.visib);
  const altimHpa = finite(raw.altim);

  return {
    icao,
    // The API reports seconds; everything downstream works in milliseconds.
    observedAt: obsTime * 1000,
    raw: raw.rawOb?.trim() ?? "",
    tempC: finite(raw.temp),
    dewpointC: finite(raw.dewp),
    // "VRB" arrives where a direction would be, for wind too variable to name.
    windDirDeg: finite(raw.wdir),
    windSpeedKt: finite(raw.wspd),
    windGustKt: finite(raw.wgst),
    visibilitySm,
    ceilingFt,
    clouds,
    altimeterInHg: altimHpa === null ? null : altimHpa / HPA_PER_INHG,
    // Only derive an unpublished category when both inputs are known.
    category: isFlightCategory(raw.fltCat)
      ? raw.fltCat
      : categoryFrom(ceilingFt, visibilitySm, clouds),
    wxString: raw.wxString?.trim() || null,
  };
}

/**
 * Reduce a batch to the latest observation per station.
 */
export function latestPerStation(raws: RawMetar[], now: number): Observation[] {
  const latest = new Map<string, Observation>();

  for (const raw of raws) {
    const observation = normalizeObservation(raw);
    if (!observation || observationFreshness(observation.observedAt, now) === "expired") continue;
    const existing = latest.get(observation.icao);
    if (!existing || observation.observedAt > existing.observedAt) {
      latest.set(observation.icao, observation);
    }
  }

  return [...latest.values()];
}

export interface RunwayEnd {
  ident: string;
  /** True bearing from the runway geometry. */
  headingTrue: number;
}

export interface RunwayWind {
  ident: string;
  /** Positive along the runway is headwind, negative is tailwind. */
  headwindKt: number;
  crosswindKt: number;
  gustHeadwindKt: number | null;
  gustCrosswindKt: number | null;
  offsetDeg: number;
}

export interface RunwayWinds {
  ends: RunwayWind[];
  favored: RunwayWind[];
}

// Parallel centerlines can differ by hundredths of a degree. Treat differences
// below half the displayed tenth of a knot as ties, including ties with zero.
const WIND_TOLERANCE_KT = 0.05;

export function runwayWinds(
  { windDirDeg, windSpeedKt, windGustKt }: Pick<Observation, "windDirDeg" | "windSpeedKt" | "windGustKt">,
  runways: RunwayEnd[],
): RunwayWinds | null {
  if (windDirDeg === null || !Number.isFinite(windDirDeg)) return null;
  if (windSpeedKt === null || !Number.isFinite(windSpeedKt) || windSpeedKt <= 0) return null;

  const gust = finite(windGustKt);
  const ends: RunwayWind[] = [];
  for (const { ident, headingTrue } of runways) {
    if (!ident || !Number.isFinite(headingTrue)) continue;
    const diff = Math.abs((windDirDeg - headingTrue) % 360);
    const offsetDeg = Math.min(diff, 360 - diff);
    const radians = offsetDeg * Math.PI / 180;
    const along = offsetDeg === 90 ? 0 : Math.cos(radians);
    const across = offsetDeg === 180 ? 0 : Math.sin(radians);
    ends.push({
      ident, offsetDeg,
      headwindKt: windSpeedKt * along,
      crosswindKt: windSpeedKt * across,
      gustHeadwindKt: gust === null ? null : gust * along,
      gustCrosswindKt: gust === null ? null : gust * across,
    });
  }
  if (!ends.length) return null;
  ends.sort((a, b) => a.ident.localeCompare(b.ident, "en", { numeric: true }));

  // Keep the components visible even when wind is light, directly across the
  // runway, or every known end has a tailwind.
  const best = Math.max(...ends.map((end) => end.headwindKt));
  const favored = windSpeedKt >= 3 && best >= WIND_TOLERANCE_KT
    ? ends.filter((end) => best - end.headwindKt < WIND_TOLERANCE_KT)
    : [];
  return { ends, favored };
}

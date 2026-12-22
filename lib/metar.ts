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
  /** FEW, SCT, BKN, OVC, CLR, SKC, OVX, VV. */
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
  /** Only an explicit VRB means variable. A missing direction is unknown. */
  windVariable: boolean;
  windSpeedKt: number | null;
  windGustKt: number | null;
  visibilitySm: number | null;
  visibilityAtLeast: boolean;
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
  /** AWC METAR values can be in hundreds of feet, despite the schema. */
  vertVis?: number | null;
  altim?: number | null;
  fltCat?: string | null;
  wxString?: string | null;
  cover?: string | null;
  clouds?: { cover?: string; base?: number | null }[] | null;
}

/** Hectopascals to inches of mercury. US altimeter settings are inHg. */
export const HPA_PER_INHG = 33.86389;

const CEILING_COVERS = new Set(["BKN", "OVC", "OVX", "VV"]);

const finite = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

// Decoded present weather groups, per https://aviationweather.gov/help/data/
const WEATHER_CODES: Record<string, string> = {
  DZ: "drizzle", RA: "rain", SN: "snow", SG: "snow grains",
  IC: "ice crystals", PL: "ice pellets", GR: "hail", GS: "snow pellets", UP: "unknown precipitation",
  BR: "mist", FG: "fog", FU: "smoke", VA: "volcanic ash", DU: "widespread dust",
  SA: "sand", HZ: "haze", PY: "spray", PO: "dust or sand whirls", SQ: "squalls",
  FC: "funnel cloud", SS: "sandstorm", DS: "dust storm",
};

const DESCRIPTORS: Record<string, string> = {
  MI: "shallow", PR: "partial", BC: "patches of", DR: "low drifting",
  BL: "blowing", FZ: "freezing",
};

/** Keep an unfamiliar group intact instead of decoding only part of it. */
export function presentWeather(value: string): string {
  return value.trim().split(/\s+/).map((group) => {
    if (group === "+FC") return "Tornado or waterspout";
    const parts = group.match(/^([-+]|VC)?(SH|TS|MI|PR|BC|DR|BL|FZ)?((?:[A-Z]{2}){0,3})$/);
    if (!parts) return group;
    const [, prefix, descriptor, rest] = parts;
    const codes = rest.match(/../g) ?? [];
    if (!codes.length && descriptor !== "SH" && descriptor !== "TS") return group;
    if (!codes.every((code) => WEATHER_CODES[code])) return group;
    const intensity = prefix === "-" ? "light " : prefix === "+" ? "heavy " : "";
    const vicinity = prefix === "VC" ? " in the vicinity" : "";
    const phenomena = codes.map((code) => WEATHER_CODES[code]);
    if (descriptor === "SH") phenomena[0] = phenomena.length ? phenomena[0] + " showers" : "showers";
    const modifier = DESCRIPTORS[descriptor] ? DESCRIPTORS[descriptor] + " " : "";
    const storm = descriptor === "TS" ? (phenomena.length ? "thunderstorm with " : "thunderstorm") : "";
    const text = storm + intensity + modifier + phenomena.join(", ") + vicinity;
    return text[0].toUpperCase() + text.slice(1);
  }).join(" · ");
}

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
  // KIAH VV002 on Dec 22 2026 had OVX.base=200 but vertVis=2. Prefer
  // the layer height in feet. Fill a missing height only when corroborated
  // by the VV group in the report body, never from a remark.
  const vertical = finite(raw.vertVis);
  const rawText = typeof raw.rawOb === "string" ? raw.rawOb.trim() : "";
  if (vertical !== null) {
    const body = rawText.split(/\bRMK\b/, 1)[0];
    const vv = body.match(/\bVV(\d{3})\b/);
    if (vv && (vertical === Number(vv[1]) || vertical === Number(vv[1]) * 100)) {
      const feet = Number(vv[1]) * 100;
      const obscured = clouds.find(({ cover }) => cover === "VV" || cover === "OVX");
      if (obscured) obscured.baseFt ??= feet;
      else if (!clouds.length) clouds.push({ cover: "VV", baseFt: feet });
    }
  }
  if (clouds.length === 0 && typeof raw.cover === "string") {
    clouds.push({ cover: raw.cover.trim().toUpperCase(), baseFt: null });
  }

  const ceilingFt = ceilingFrom(clouds);
  const visibilitySm = parseVisibility(raw.visib);
  const altimHpa = finite(raw.altim);
  const direction = finite(raw.wdir);

  return {
    icao,
    // The API reports seconds; everything downstream works in milliseconds.
    observedAt: obsTime * 1000,
    raw: rawText,
    tempC: finite(raw.temp),
    dewpointC: finite(raw.dewp),
    // "VRB" arrives where a direction would be, for wind too variable to name.
    windDirDeg: direction !== null && direction >= 0 && direction <= 360 ? direction : null,
    windVariable: raw.wdir === "VRB",
    windSpeedKt: finite(raw.wspd),
    windGustKt: finite(raw.wgst),
    visibilitySm,
    visibilityAtLeast: typeof raw.visib === "string" && raw.visib.trim().endsWith("+"),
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

/** Keep recent observations from the same fetch, with one row per reporting time. */
export function groupObservations(raws: RawMetar[], now: number) {
  const stations = new Map<string, Map<number, Observation>>();

  for (const raw of raws) {
    const observation = normalizeObservation(raw);
    if (!observation || observationFreshness(observation.observedAt, now) === "expired") continue;
    const { icao, observedAt } = observation;
    const reports = stations.get(icao) ?? new Map<number, Observation>();
    if (!reports.has(observedAt)) reports.set(observedAt, observation);
    stations.set(icao, reports);
  }

  const observations: Observation[] = [];
  const history: Record<string, Observation[]> = {};
  for (const reports of stations.values()) {
    const [latest, ...earlier] = [...reports.values()].sort((a, b) => b.observedAt - a.observedAt);
    observations.push(latest);
    if (earlier.length) history[latest.icao] = earlier;
  }
  return { observations, history };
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
  /** Looking down this runway, which side is the wind coming from? */
  crosswindFrom: "left" | "right" | null;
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
    const diff = (windDirDeg - headingTrue + 540) % 360 - 180;
    const offsetDeg = Math.abs(diff);
    const radians = offsetDeg * Math.PI / 180;
    const along = offsetDeg === 90 ? 0 : Math.cos(radians);
    const across = offsetDeg === 180 ? 0 : Math.sin(radians);
    ends.push({
      ident, offsetDeg,
      crosswindFrom: across === 0 ? null : diff > 0 ? "right" : "left",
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

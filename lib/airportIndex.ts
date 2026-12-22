import type { AirportProperties, LonLat } from "./airspace";
import { AIRPORTS_WITH_FEEDS, feedsFor, type Feed } from "./feeds";

export type AirportCollection = GeoJSON.FeatureCollection<GeoJSON.Point, AirportProperties>;

export interface Airport {
  ident: string;
  name: string;
  municipality: string | null;
  elevationFt: number | null;
  position: LonLat;
  feeds: Feed[];
  codes: string[];
  searchName: string;
  city: string;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toUpperCase();
}

export function indexAirports(collection: AirportCollection) {
  const byIdent = new Map<string, Airport>();
  for (const { properties, geometry } of collection.features) {
    const { ident, icao, name, municipality } = properties;
    if (!ident || geometry.type !== "Point") continue;
    const codes = [ident];
    if (icao && icao !== ident) codes.push(icao);
    // The bundled data has no IATA column. Support the short form of K-prefixed fields.
    const code = icao || ident;
    if (/^K[A-Z0-9]{3}$/.test(code)) codes.push(code.slice(1));
    byIdent.set(ident, {
      ident, name, municipality, codes, elevationFt: properties.elevationFt ?? null,
      position: geometry.coordinates as LonLat,
      feeds: feedsFor(ident),
      searchName: normalize(name),
      city: normalize(municipality ?? ""),
    });
  }
  return { collection, byIdent };
}

export type AirportIndex = ReturnType<typeof indexAirports>;

let cache: Promise<AirportIndex> | null = null;

export function loadAirports() {
  cache ??= fetch("/data/airports.geojson", { signal: AbortSignal.timeout(20_000) })
    .then((response) => {
      if (!response.ok) throw new Error(`airports: HTTP ${response.status}`);
      return response.json() as Promise<AirportCollection>;
    })
    .then(indexAirports)
    .catch((error) => {
      cache = null;
      throw error;
    });
  return cache;
}

function matchRank(airport: Airport, query: string) {
  if (airport.ident === query) return 0;
  if (airport.codes.includes(query)) return 1;
  if (airport.codes.some((code) => code.startsWith(query))) return 2;
  if (airport.searchName === query || airport.city === query) return 3;
  if (airport.searchName.startsWith(query) || airport.city.startsWith(query)) return 4;
  if (airport.searchName.includes(query)) return 5;
  return -1;
}

export function searchAirports({ byIdent }: AirportIndex, value: string): Airport[] {
  const query = normalize(value);
  if (!query) {
    return AIRPORTS_WITH_FEEDS.slice().sort().flatMap((ident) => byIdent.get(ident) ?? []);
  }

  // A decimal frequency or a receiver after an airport code narrows the
  // choices. Keep city searches like "San Jose" intact.
  const radio = query.match(/^(?:([A-Z0-9]{3,4})\s+)?(1[1-3]\d(?:\.\d{0,3})?)(?:\s*MHZ)?$/);
  const position = query.match(/^([A-Z0-9]{3,4})\s+(.+)$/);
  // Leave bare three-digit identifiers available for airport searches.
  if (position || (radio && (query.includes(".") || query.endsWith("MHZ")))) {
    const code = (radio ?? position)?.[1];
    const results: Airport[] = [];
    for (const ident of AIRPORTS_WITH_FEEDS) {
      const airport = byIdent.get(ident);
      if (!airport || (code && !airport.codes.includes(code))) continue;
      const feeds = airport.feeds.filter(feed => radio
        ? feed.mhz.some(mhz => mhz.toFixed(3).startsWith(radio[2]))
        : normalize(feed.positions).includes(position![2]));
      if (radio) {
        feeds.sort((a, b) => Number(!!a.down) - Number(!!b.down) || a.mhz.length - b.mhz.length);
      }
      if (feeds.length) results.push({ ...airport, feeds });
    }
    if (radio || results.length) return results;
  }

  const matches = [];
  for (const airport of byIdent.values()) {
    const rank = matchRank(airport, query);
    if (rank >= 0) matches.push({ airport, rank });
  }
  return matches.sort((a, b) =>
    a.rank - b.rank ||
    Number(!!b.airport.feeds.length) - Number(!!a.airport.feeds.length) ||
    a.airport.ident.localeCompare(b.airport.ident),
  ).map(({ airport }) => airport);
}

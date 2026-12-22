import { findFeed, type Feed } from "./feeds";
import { parseMapView, type MapView } from "./mapView";

export interface MapLink {
  view: MapView;
  airport?: string;
  feed?: Feed;
}

/** The fragment stays out of HTTP requests. Never copy query parameters,
 * aircraft IDs, clips, transcripts, device settings or the previous fragment. */
export function mapLinkUrl(location: Pick<Location, "origin" | "pathname">, { view, airport, feed }: MapLink) {
  const camera = [view.latitude.toFixed(6), view.longitude.toFixed(6), view.zoom.toFixed(3)];
  if (view.bearing || view.pitch) camera.push(view.bearing.toFixed(2), view.pitch.toFixed(2));
  const params = new URLSearchParams({ layer: view.basemap });
  if (airport) params.set("airport", airport);
  if (feed) params.set("feed", feed.mount);
  return `${location.origin}${location.pathname}#map=${camera.join(",")}&${params}`;
}

export function parseMapLink(hash: string): MapLink | null {
  if (!hash.startsWith("#map=") || hash.length > 512) return null;
  const params = new URLSearchParams(hash.slice(1));
  for (const key of ["map", "layer", "airport", "feed"]) {
    if (params.getAll(key).length > 1) return null;
  }
  const camera = params.get("map")?.split(",");
  if (!camera || ![3, 5].includes(camera.length) || camera.some((part) => !/^-?\d+(\.\d+)?$/.test(part))) return null;
  const [latitude, longitude, zoom, bearing = 0, pitch = 0] = camera.map(Number);
  const view = parseMapView({ latitude, longitude, zoom, pitch, bearing, basemap: params.get("layer") });
  if (!view) return null;
  const airport = params.get("airport")?.toUpperCase();
  return {
    view,
    airport: airport && /^[A-Z0-9-]{1,12}$/.test(airport) ? airport : undefined,
    feed: findFeed(params.get("feed") ?? ""),
  };
}

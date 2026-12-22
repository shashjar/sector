import type { TrafficPicture } from "@/lib/adsb";
import { TARGET_STALE_AFTER_SEC } from "@/lib/aviation";

const HISTORY_MS = 60_000;
const MAX_REPORTS = 12;
const STALE_MS = TARGET_STALE_AFTER_SEC * 1000;

interface Observation {
  at: number;
  lon: number;
  lat: number;
}

/** Only map reports enter this history. Interpolated positions and the
 * receiver's separate picture for callsign matching never become dots. */
export function createTrails() {
  let tracks = new Map<string, Observation[]>();
  let data: GeoJSON.FeatureCollection<GeoJSON.Point> = { type: "FeatureCollection", features: [] };
  let selection: string | null = null;
  let visible: ReadonlySet<string> | null = null;
  let refreshAt = 0;

  function observe(picture: TrafficPicture | null, now: number) {
    const next = new Map<string, Observation[]>();
    if (picture) {
      for (const { id, lat, lon, positionAgeSec } of picture.aircraft) {
        const at = Math.min(picture.fetchedAt, now) - Math.max(0, positionAgeSec) * 1000;
        if (now - at >= STALE_MS) continue;
        const reports = tracks.get(id) ?? [];
        const last = reports.at(-1);
        if (!last || at > last.at) {
          if (last && at - last.at >= STALE_MS) reports.length = 0;
          else if (last?.lon === lon && last.lat === lat) reports.pop();
          reports.push({ at, lon, lat });
          if (reports.length > MAX_REPORTS) reports.shift();
        }
        next.set(id, reports);
      }
    }
    tracks = next;
    refreshAt = 0;
  }

  function frame(now: number, selectedId: string | null, filteredIds: ReadonlySet<string> | null) {
    // Fade once per second, independently of the faster marker animation.
    if (now < refreshAt && selectedId === selection && visible === filteredIds) return data;
    refreshAt = now + 1000;
    selection = selectedId;
    visible = filteredIds;
    const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
    for (const [id, reports] of tracks) {
      const expires = reports[reports.length - 1].at + STALE_MS;
      if (now >= expires) {
        tracks.delete(id);
        continue;
      }
      refreshAt = Math.min(refreshAt, expires);
      while (reports[0].at <= now - HISTORY_MS) reports.shift();
      if (visible && id !== selectedId && !visible.has(id)) continue;
      for (const { at, lon, lat } of reports) {
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [lon, lat] },
          properties: { selected: id === selectedId, freshness: 1 - (now - at) / HISTORY_MS },
        });
      }
    }
    data = { type: "FeatureCollection", features };
    return data;
  }

  return { observe, frame };
}

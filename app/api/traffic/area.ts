import distance from "@turf/distance";

import { MAX_QUERY_RADIUS_NM, type TrafficPicture } from "@/lib/adsb";

export interface Area {
  lat: number;
  lon: number;
  radius: number;
}

const SHARED_RADII_NM = [10, 20, 40, 80, 160, MAX_QUERY_RADIUS_NM];
// Longitude spacing grows quickly near the poles, where few people look.
const MAX_GRID_LATITUDE = 75;

const separation = (area: Area, lat: number, lon: number) =>
  distance([area.lon, area.lat], [lon, lat], { units: "nauticalmiles" });

/**
 * Smallest shared circle that contains the whole requested one, so people
 * looking at nearly the same place can use one provider snapshot. Falls back
 * to the exact area when no shared circle can cover it.
 */
export function sharedArea(area: Area): Area {
  if (Math.abs(area.lat) > MAX_GRID_LATITUDE) return area;
  for (const radius of SHARED_RADII_NM) {
    if (radius < area.radius) continue;
    // Centers sit half a radius apart. One degree of latitude is 60 nm.
    const latStep = radius / 2 / 60;
    const row = Math.round(area.lat / latStep) * latStep;
    const lonStep = latStep / Math.cos((row * Math.PI) / 180);
    // Test the center that the provider actually receives.
    const lat = Number(row.toFixed(5));
    const lon = Number((Math.round(area.lon / lonStep) * lonStep).toFixed(5));
    if (Math.abs(lon) > 180) continue;
    if (separation(area, lat, lon) + area.radius <= radius) return { lat, lon, radius };
  }
  return area;
}

/** Only the aircraft the caller asked for, with the original observation time. */
export function withinArea(picture: TrafficPicture, area: Area): TrafficPicture {
  return {
    ...picture,
    aircraft: picture.aircraft.filter(({ lat, lon }) => separation(area, lat, lon) <= area.radius),
  };
}

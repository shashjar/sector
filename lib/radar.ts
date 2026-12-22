// Regional bounds and layer IDs from the NWS MRMS WMS GetCapabilities documents.
// https://opengeo.ncep.noaa.gov/geoserver/www/index.html
interface Mosaic {
  id: string;
  label: string;
  bounds: [number, number, number, number];
}

const MOSAICS: Mosaic[] = [
  { id: "conus", label: "CONUS", bounds: [-130, 20, -60, 55] },
  { id: "alaska", label: "AK", bounds: [-176, 50, -126, 72] },
  { id: "hawaii", label: "HI", bounds: [-164, 15, -151, 26] },
  { id: "carib", label: "Caribbean", bounds: [-90, 10, -60, 25] },
  { id: "guam", label: "Guam", bounds: [140, 9, 150, 18] },
];

// One named mosaic at a time, so every visible tile has the same image time.
export function radarRegion({ lng, lat }: { lng: number; lat: number }) {
  const lon = ((lng + 180) % 360 + 360) % 360 - 180;
  return MOSAICS.find(({ bounds: [west, south, east, north] }) =>
    lon >= west && lon <= east && lat >= south && lat <= north,
  );
}

function service(region: Mosaic) {
  return `https://opengeo.ncep.noaa.gov/geoserver/${region.id}/${region.id}_bref_qcd/ows?service=WMS&version=1.3.0`;
}

export function capabilitiesUrl(region: Mosaic) {
  return service(region) + "&request=GetCapabilities";
}

/** The default time on the single-layer WMS document is the latest available scan. */
export function imageTime(xml: string) {
  const dimension = xml.match(/<Dimension\b[^>]*\bname=["']time["'][^>]*>/i)?.[0];
  const value = dimension?.match(/\bdefault=["'](\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)["']/i)?.[1];
  if (!value || !Number.isFinite(Date.parse(value))) throw new Error("Radar time unavailable");
  return Date.parse(value);
}

export function radarFrame(region: Mosaic, time: number) {
  const stamp = new Date(time).toISOString();
  return {
    id: `radar-${region.id}-${time}`,
    region,
    time,
    tile: service(region) + `&request=GetMap&layers=${region.id}_bref_qcd&styles=` +
      "&format=image/png&transparent=true&height=512&width=512&crs=EPSG:3857" +
      `&bbox={bbox-epsg-3857}&time=${stamp}`,
  };
}

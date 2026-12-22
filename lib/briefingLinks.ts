// Official US sources. Open directly without attaching any map position,
// selected airport, practice answer or private briefing to the URL.
const aeronav = "https://www.faa.gov/air_traffic/flight_info/aeronav/";

export const briefingLinks = {
  flightService: "https://www.1800wxbrief.com/Website/",
  weather: "https://aviationweather.gov/",
  notams: "https://notams.aim.faa.gov/notamSearch/",
  tfrs: "https://tfr.faa.gov/",
  charts: aeronav + "digital_products/vfr/",
  supplements: aeronav + "digital_products/dafd/",
  alerts: aeronav + "safety_alerts/",
  dtpp: aeronav + "digital_products/dtpp/",
} as const;

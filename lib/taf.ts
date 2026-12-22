import { z } from "zod";

import { parseVisibility, presentWeather } from "./metar";

// Aviation Weather Center JSON, https://aviationweather.gov/data/schema/openapi.yaml.
// A TEMPO or PROB group can include only the conditions that change.
const time = z.number().int().positive().max(8_640_000_000_000).transform((seconds) => seconds * 1000);
const measurement = z.number().nonnegative().nullish();
const period = z.object({
  timeFrom: time,
  timeTo: time,
  timeBec: time.nullish(),
  fcstChange: z.enum(["FM", "TEMPO", "BECMG", "PROB"]).nullish(),
  probability: z.number().min(0).max(100).nullish(),
  wdir: z.union([z.number().min(0).max(360), z.literal("VRB")]).nullish(),
  wspd: measurement,
  wgst: measurement,
  visib: z.union([z.string(), measurement]),
  wxString: z.string().nullish(),
  vertVis: measurement,
  wshearHgt: measurement,
  wshearDir: measurement,
  wshearSpd: measurement,
  clouds: z.array(z.object({ cover: z.string(), base: measurement, type: z.string().nullish() })).nullish(),
  notDecoded: z.string().nullish(),
});

const issuance = z.object({
  icaoId: z.string(),
  issueTime: z.iso.datetime({ offset: true }).transform(Date.parse),
}).loose();

const forecast = z.object({
  validTimeFrom: time,
  validTimeTo: time,
  rawTAF: z.string().trim().min(1),
  // Prefer the original TAF alone to a partial timeline missing a change group.
  fcsts: z.array(period).catch([]),
});

const cover: Record<string, string> = {
  FEW: "Few", SCT: "Scattered", BKN: "Broken", OVC: "Overcast", SKC: "Clear",
  OVX: "Obscured", VV: "Vertical visibility",
};

function describePeriod(p: z.infer<typeof period>) {
  const conditions: string[] = [];
  if (p.wspd === 0) conditions.push("Calm");
  else if (p.wspd != null) {
    const direction = typeof p.wdir === "number" ? `${p.wdir}°` : p.wdir === "VRB" ? "Variable" : "Direction unknown";
    conditions.push(`${direction} at ${p.wspd}${p.wgst != null ? "G" + p.wgst : ""} kt`);
  }
  const visibility = parseVisibility(p.visib);
  if (visibility !== null) {
    const greater = typeof p.visib === "string" && p.visib.endsWith("+");
    conditions.push(`${greater ? ">" : ""}${visibility} SM`);
  }
  if (p.wxString) conditions.push(presentWeather(p.wxString));
  if (p.vertVis != null) conditions.push(`Vertical visibility ${p.vertVis} ft`);
  for (const cloud of p.clouds ?? []) {
    if (p.vertVis != null && (cloud.cover === "OVX" || cloud.cover === "VV")) continue;
    const height = cloud.base == null ? "" : ` ${cloud.base.toLocaleString("en-US")} ft`;
    conditions.push((cover[cloud.cover] ?? cloud.cover) + height + (cloud.type ? " " + cloud.type : ""));
  }
  if (p.wshearHgt != null) {
    const wind = p.wshearDir != null && p.wshearSpd != null ? ` (${p.wshearDir}° at ${p.wshearSpd} kt)` : "";
    conditions.push(`Wind shear to ${p.wshearHgt.toLocaleString("en-US")} ft${wind}`);
  }
  if (p.notDecoded || !conditions.length) conditions.push("See raw TAF");

  let label = "Prevailing";
  if (p.fcstChange === "TEMPO") label = "Temporary";
  if (p.fcstChange === "BECMG") label = "Becoming";
  if (p.fcstChange === "PROB") label = "Chance";
  if (p.probability != null) label = `${p.probability}% ${label.toLowerCase()}`;
  return {
    from: p.timeFrom,
    to: p.fcstChange === "BECMG" ? p.timeBec ?? p.timeTo : p.timeTo,
    label,
    conditions: conditions.join(" · "),
  };
}

export function latestTaf(records: unknown[], station: string, now: number) {
  // Choose the issuance before validating the body. A cancellation without
  // validity times still supersedes the previous forecast.
  let issued: z.infer<typeof issuance> | undefined;
  for (const record of records) {
    const result = issuance.safeParse(record);
    if (!result.success || result.data.icaoId !== station) continue;
    if (!issued || result.data.issueTime > issued.issueTime) issued = result.data;
  }
  if (!issued || issued.issueTime > now) return null;
  const latest = forecast.safeParse(issued).data;
  if (!latest || latest.validTimeTo <= now ||
    latest.validTimeTo <= latest.validTimeFrom || /\b(?:NIL|CNL)\b/.test(latest.rawTAF)) return null;
  const periods = latest.fcsts.map(describePeriod);
  const valid = periods.every(({ from, to }) =>
    from >= latest.validTimeFrom && to <= latest.validTimeTo && from < to,
  );
  return {
    station,
    issuedAt: issued.issueTime,
    validFrom: latest.validTimeFrom,
    validTo: latest.validTimeTo,
    raw: latest.rawTAF,
    periods: valid ? periods : [],
  };
}

export type Taf = NonNullable<ReturnType<typeof latestTaf>>;

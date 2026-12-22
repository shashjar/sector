import { latestTaf } from "@/lib/taf";
import { retryAfterMs } from "@/lib/trafficRetry";

const UPSTREAM = "https://aviationweather.gov/api/data/taf";

function error(message: string, status: number, headers?: Record<string, string>) {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

export async function GET(request: Request) {
  const station = new URL(request.url).searchParams.get("station")?.trim().toUpperCase();
  if (!station || !/^[A-Z0-9]{4}$/.test(station)) return error("Invalid station", 400);

  try {
    const response = await fetch(`${UPSTREAM}?ids=${station}&format=json`, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: "application/json", "user-agent": "Sector/0.1" },
      cache: "no-store",
    });
    if (response.status === 429) {
      const delay = retryAfterMs(response.headers.get("retry-after"), 120_000);
      return error("Forecast service rate limited", 429, { "retry-after": String(Math.ceil(delay / 1000)) });
    }
    if (!response.ok) return error("Forecast service unavailable", 502);
    const records = response.status === 204 ? [] : await response.json();
    if (!Array.isArray(records)) return error("Invalid forecast response", 502);

    const now = Date.now();
    const forecast = latestTaf(records, station, now);
    // Only reuse on this device, for five minutes at most and never beyond validity.
    const seconds = forecast ? Math.min(300, Math.floor((forecast.validTo - now) / 1000)) : 300;
    return Response.json({ forecast }, {
      headers: { "cache-control": `private, max-age=${seconds}, must-revalidate` },
    });
  } catch (cause) {
    return error("Forecast service unavailable", cause instanceof SyntaxError ? 502 : 504);
  }
}

import { groupObservations, LOOKBACK_HOURS } from "@/lib/metar";
import { retryAfterMs } from "@/lib/trafficRetry";
import { monitorUpstream } from "../upstream";

/**
 * Current weather for a batch of stations.
 */

const UPSTREAM = "https://aviationweather.gov/api/data/metar";
const beginMetar = monitorUpstream("metar");

const MAX_STATIONS = 120;

const TIMEOUT_MS = 8000;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("ids");
  if (!raw || raw.trim() === "") {
    return json({ error: "ids is required" }, 400);
  }

  const ids = [
    ...new Set(
      raw
        .split(",")
        .map((id) => id.trim().toUpperCase())
        // ICAO identifiers only — the weather network keys on them, and most
        // small US fields have an FAA code instead and simply do not report.
        .filter((id) => /^[A-Z0-9]{4}$/.test(id)),
    ),
  ]
    .sort()
    .slice(0, MAX_STATIONS);

  if (ids.length === 0) {
    return json({ observations: [], history: {}, fetchedAt: Date.now() });
  }

  const attempt = beginMetar();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(
      `${UPSTREAM}?ids=${ids.join(",")}&format=json&hours=${LOOKBACK_HOURS}`,
      {
        signal: timeout,
        headers: { accept: "application/json", "user-agent": "Sector/0.1" },
        // Time-based revalidation can serve an old batch during a refresh.
        cache: "no-store",
      },
    );

    if (!response.ok) attempt.failure(response);
    if (response.status === 429) {
      const delay = retryAfterMs(response.headers.get("retry-after"), 120_000);
      return Response.json({ error: "weather feed rate limited" }, {
        status: 429,
        headers: { "cache-control": "no-store", "retry-after": String(Math.ceil(delay / 1000)) },
      });
    }
    if (!response.ok) {
      return json({ error: `weather service returned ${response.status}` }, 502);
    }

    const records = response.status === 204 ? [] : await response.json();
    if (!Array.isArray(records)) {
      attempt.failure(new SyntaxError());
      return json({ error: "invalid weather response" }, 502);
    }
    attempt.success();
    const fetchedAt = Date.now();
    return json({ ...groupObservations(records, fetchedAt), fetchedAt });
  } catch (error) {
    attempt.failure(timeout.aborted ? timeout.reason : error);
    if (error instanceof SyntaxError) return json({ error: "invalid weather response" }, 502);
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return json(
      { error: timedOut ? "weather service timed out" : "weather service unreachable" },
      504,
    );
  }
}

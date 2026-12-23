import { MAX_QUERY_RADIUS_NM, normalizeResponse, type TrafficPicture } from "@/lib/adsb";
import { retryAfterMs } from "@/lib/trafficRetry";
import { monitorUpstream } from "../upstream";
import { sharedArea, withinArea } from "./area";
import {
  CACHE_MS, fresh, INITIAL_BACKOFF_MS, MIN_REQUEST_INTERVAL_MS, nextBackoff,
  sharedTraffic, sharedTrafficEnabled, TRAFFIC_TIMEOUT_MS, type TrafficResult,
} from "./shared";

/**
 * Live traffic for a point and radius.
 */

const UPSTREAM = "https://api.adsb.lol/v2/point";
const beginTraffic = monitorUpstream("traffic");

// Browsers poll on a fixed beat. Refusing a busy moment outright can refuse the
// same person on every beat, so hold the request briefly for its turn instead.
const MAX_TURN_WAIT_MS = 2_000;
const TURN_CHECK_MS = 50;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Identical requests share work here even when the cross-instance store is on.
const cache = new Map<string, TrafficPicture>();
let pending: { url: string; response: Promise<TrafficPicture | Response> } | null = null;
let nextRequestAt = 0;
let cooldownUntil = 0;
let backoffMs = INITIAL_BACKOFF_MS;

function rateLimited(until: number) {
  return Response.json(
    { error: "traffic feed rate limited" },
    {
      status: 429,
      headers: {
        "retry-after": String(Math.max(1, Math.ceil((until - Date.now()) / 1000))),
        "cache-control": "no-store",
      },
    },
  );
}

// Only successful public snapshots can be shared by the CDN. Do not let
// a late hit on the in-process cache start another full cache window.
function snapshotResponse(picture: TrafficPicture) {
  const remaining = Math.floor((CACHE_MS - Math.max(0, Date.now() - picture.fetchedAt)) / 1000);
  const headers = new Headers({ "cache-control": "no-store" });
  if (remaining > 0) headers.set("Vercel-CDN-Cache-Control", `public, s-maxage=${remaining}`);
  return Response.json(picture, { headers });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const read = (name: string): number | null => {
    const raw = params.get(name);
    if (raw === null || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };

  const lat = read("lat");
  const lon = read("lon");
  const radius = read("radius");

  if (lat === null || lon === null || radius === null) {
    return Response.json(
      { error: "lat, lon and radius are required and must be numbers" },
      { status: 400 },
    );
  }
  if (radius <= 0) {
    return Response.json({ error: "radius must be positive" }, { status: 400 });
  }
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: "coordinates out of range" }, { status: 400 });
  }
  if (radius > MAX_QUERY_RADIUS_NM) {
    // The client suppresses the query past this, so reaching here means a
    // hand-built request. Say why rather than passing a doomed call upstream.
    return Response.json(
      {
        error: `radius exceeds ${MAX_QUERY_RADIUS_NM} nm`,
        maxRadiusNm: MAX_QUERY_RADIUS_NM,
      },
      { status: 400 },
    );
  }

  // The upstream takes whole nautical miles and rejects a radius below 1.
  const queryRadius = Math.max(1, Math.min(Math.ceil(radius), MAX_QUERY_RADIUS_NM));
  const area = { lat, lon, radius };
  const query = sharedArea({ lat, lon, radius: queryRadius });
  const url = `${UPSTREAM}/${query.lat.toFixed(5)}/${query.lon.toFixed(5)}/${query.radius}`;
  const reply = (result: TrafficPicture | Response) =>
    result instanceof Response ? result.clone() : snapshotResponse(withinArea(result, area));

  const shared = sharedTrafficEnabled();
  const deadline = Date.now() + MAX_TURN_WAIT_MS;
  for (;;) {
    // A canceled waiter should not start a new fetch. Existing shared work
    // can still serve other viewers.
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const now = Date.now();
    for (const [key, picture] of cache) {
      if (!fresh(picture, now)) cache.delete(key);
    }
    // Preserve the observation timestamp so cached positions still age out.
    const picture = cache.get(url);
    if (picture) return reply(picture);
    if (now < cooldownUntil) return rateLimited(cooldownUntil);
    if (pending?.url === url) return reply(await pending.response);
    if (!pending && (shared || now >= nextRequestAt)) break;
    if (now >= deadline) return rateLimited(Math.max(nextRequestAt, now + MIN_REQUEST_INTERVAL_MS));
    await sleep(TURN_CHECK_MS);
  }

  if (!shared) nextRequestAt = Date.now() + MIN_REQUEST_INTERVAL_MS;
  const response = fetchTraffic(url, shared);
  pending = { url, response };
  try {
    return reply(await response);
  } finally {
    pending = null;
  }
}

async function fetchTraffic(url: string, shared: boolean): Promise<TrafficPicture | Response> {
  const result = shared
    ? await sharedTraffic(url, (delay) => requestTraffic(url, delay))
    : await requestTraffic(url, backoffMs);
  if (result instanceof Response) return result;
  if ("delayMs" in result) {
    cooldownUntil = Date.now() + result.delayMs;
    if (!shared) backoffMs = nextBackoff(backoffMs);
    return rateLimited(cooldownUntil);
  }
  const { picture } = result;
  if (!fresh(picture)) {
    return Response.json({ error: "traffic snapshot expired" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  backoffMs = INITIAL_BACKOFF_MS;
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(url, picture);
  return picture;
}

async function requestTraffic(url: string, fallbackMs: number): Promise<TrafficResult> {
  const attempt = beginTraffic();
  const timeout = AbortSignal.timeout(TRAFFIC_TIMEOUT_MS);
  try {
    const key = process.env.ADSB_LOL_API_KEY?.trim();
    const response = await fetch(
      url,
      {
        signal: timeout,
        headers: {
          accept: "application/json",
          "user-agent": "Sector/0.1",
          ...(key ? { "x-api-key": key } : {}),
        },
        redirect: "error",
        cache: "no-store",
      },
    );

    if (!response.ok) attempt.failure(response);
    if (response.status === 429) {
      return { delayMs: retryAfterMs(response.headers.get("retry-after"), fallbackMs) };
    }
    if (response.status === 401 || response.status === 403) {
      return Response.json({ code: "access_denied", error: "traffic access denied" }, {
        status: 502, headers: { "cache-control": "no-store" },
      });
    }

    if (!response.ok) {
      return Response.json(
        { error: `traffic feed returned ${response.status}` },
        { status: 502 },
      );
    }

    const data = await response.json();
    if (!Array.isArray(data?.ac)) {
      attempt.failure(new SyntaxError("Missing aircraft array"));
      return Response.json({ error: "invalid traffic response" }, { status: 502 });
    }
    const aircraft = normalizeResponse(data);
    attempt.success();
    return { picture: { aircraft, fetchedAt: Date.now() } };
  } catch (error) {
    attempt.failure(timeout.aborted ? timeout.reason : error);
    // A timeout and a network failure are the same thing to the client: the
    // feed is unreachable and the last known picture should be kept.
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return Response.json(
      { error: timedOut ? "traffic feed timed out" : "traffic feed unreachable" },
      { status: 504 },
    );
  }
}

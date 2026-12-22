import { createHash, randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";

import type { TrafficPicture } from "@/lib/adsb";
import { monitorUpstream } from "../upstream";

export const CACHE_MS = 5_000;
export const TRAFFIC_TIMEOUT_MS = 8_000;
export const MIN_REQUEST_INTERVAL_MS = 1_000;
export const INITIAL_BACKOFF_MS = 30_000;
export const nextBackoff = (delay: number) => Math.min(delay * 2, 300_000);

export type TrafficResult = { picture: TrafficPicture } | { delayMs: number } | Response;

const beginCacheRequest = monitorUpstream("trafficCache");
const REDIS_TIMEOUT_MS = 1_500;
// Allow for both Redis round trips and the eight-second provider timeout.
const LEASE_MS = 15_000;
class InvalidCacheConfiguration extends Error {}

// Every script uses the same Redis hash slot. KEYS are the viewport snapshot,
// global in-flight owner, global cooldown/spacing gate and next backoff.
// Redis makes the decision and reserves the only upstream slot atomically.
const CLAIM = `
local hit = redis.call('GET', KEYS[1])
if hit then return {'hit', hit} end
local owner = redis.call('GET', KEYS[2])
if owner then
  if string.sub(owner, 1, #KEYS[1]) == KEYS[1] then return {'pending'} end
  return {'wait', ARGV[3]}
end
local ttl = redis.call('PTTL', KEYS[3])
if ttl == -1 then return {'invalid'} end
if ttl >= 0 then return {'wait', math.max(1, ttl)} end
redis.call('SET', KEYS[2], ARGV[1], 'PX', ARGV[2])
return {'owner', redis.call('GET', KEYS[4]) or ARGV[4]}
`;

// A paused process that outlives its lease must never overwrite a newer
// picture, release another caller's reservation or clear its cooldown.
const FINISH = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
if tonumber(ARGV[2]) > 0 then
  redis.call('SET', KEYS[3], '1', 'PX', ARGV[2])
end
if ARGV[3] == 'picture' then
  redis.call('SET', KEYS[1], ARGV[4], 'PXAT', ARGV[5])
  redis.call('DEL', KEYS[4])
elseif ARGV[3] == 'limited' then
  redis.call('SET', KEYS[4], ARGV[4], 'PX', tonumber(ARGV[2]) + 3600000)
end
redis.call('DEL', KEYS[2])
return 1
`;

// Cache entries can survive a deployment. Accept only the public response
// shape, never pass arbitrary JSON from the store through to the CDN.
const nullableNumber = z.number().nullable();
const snapshot: z.ZodType<TrafficPicture> = z.strictObject({
  fetchedAt: z.number().int().positive(),
  aircraft: z.array(z.strictObject({
    id: z.string(), callsign: z.string(), registration: z.string().nullable(), type: z.string().nullable(),
    lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180),
    altitudeFt: nullableNumber, onGround: z.boolean(), groundSpeedKt: nullableNumber,
    trackDeg: nullableNumber, verticalRateFpm: nullableNumber,
    squawk: z.string().nullable(), positionAgeSec: z.number(),
  })),
});

export function sharedTrafficEnabled() {
  return Boolean(process.env.TRAFFIC_REDIS_REST_URL?.trim() || process.env.TRAFFIC_REDIS_REST_TOKEN?.trim());
}

async function runScript(script: string, keys: string[], args: (string | number)[]) {
  const url = process.env.TRAFFIC_REDIS_REST_URL?.trim();
  const token = process.env.TRAFFIC_REDIS_REST_TOKEN?.trim();
  if (!url || !token || !/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/i.test(url)) {
    throw new InvalidCacheConfiguration("Invalid traffic cache configuration");
  }
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(["EVAL", script, keys.length, ...keys, ...args]),
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw response;
  const data = await response.json();
  if (data?.error || data?.result == null) throw new SyntaxError();
  return data.result as unknown;
}

function delay(value: unknown) {
  const ms = Number(value);
  if (!Number.isSafeInteger(ms) || ms <= 0) throw new SyntaxError();
  return ms;
}

export function fresh(picture: TrafficPicture, now = Date.now()) {
  return picture.fetchedAt <= now && now - picture.fetchedAt < CACHE_MS;
}

export async function sharedTraffic(
  area: string,
  load: (backoffMs: number) => Promise<TrafficResult>,
): Promise<TrafficResult> {
  const prefix = "sector:{traffic}:v1:";
  const key = prefix + createHash("sha256").update(area).digest("hex");
  const owner = key + ":" + randomUUID();
  const keys = [key, prefix + "owner", prefix + "gate", prefix + "backoff"];
  const attempt = beginCacheRequest();
  let providerDelay: number | undefined;
  try {
    // Bound retries for identical simultaneous misses. Other areas never wait.
    for (const pause of [0, 150, 350]) {
      if (pause) await wait(pause);
      const sentAt = Date.now();
      const claim = await runScript(CLAIM, keys, [owner, LEASE_MS, MIN_REQUEST_INTERVAL_MS, INITIAL_BACKOFF_MS]);
      if (!Array.isArray(claim)) throw new SyntaxError();
      const [kind, value] = claim;
      if (kind === "pending") continue;
      if (kind === "hit") {
        const picture = snapshot.parse(JSON.parse(value));
        if (!fresh(picture)) throw new SyntaxError();
        attempt.success();
        return { picture };
      }
      if (kind === "wait") {
        const delayMs = delay(value);
        attempt.success();
        return { delayMs };
      }
      if (kind !== "owner") throw new SyntaxError();

      // A frozen worker can wake after its timers should have fired.
      if (Date.now() - sentAt + TRAFFIC_TIMEOUT_MS + REDIS_TIMEOUT_MS >= LEASE_MS) {
        throw new Error("Insufficient time remaining on traffic reservation");
      }
      const backoff = delay(value);
      const start = performance.now();
      const result = await load(backoff);
      if ("delayMs" in result) providerDelay = result.delayMs;
      // Measure from the actual provider call, excluding the lease round trip.
      const spacing = Math.max(0, MIN_REQUEST_INTERVAL_MS - Math.floor(performance.now() - start));
      const finish = "picture" in result
        ? [spacing, "picture", JSON.stringify(result.picture), result.picture.fetchedAt + CACHE_MS]
        : "delayMs" in result
          ? [Math.max(spacing, Math.ceil(result.delayMs)), "limited", nextBackoff(backoff)]
          : [spacing, "failed"];
      const published = await runScript(FINISH, keys, [owner, ...finish]);
      if (published !== 1) throw new Error("Traffic reservation expired");
      attempt.success();
      return result;
    }
    attempt.success();
    return { delayMs: MIN_REQUEST_INTERVAL_MS };
  } catch (error) {
    // Once configured, never bypass the shared quota during a Redis outage.
    attempt.failure(error);
    // Even if publication fails, keep a provider cooldown on this instance.
    if (providerDelay) return { delayMs: providerDelay };
    const setup = error instanceof InvalidCacheConfiguration ||
      (error instanceof Response && (error.status === 401 || error.status === 403));
    return Response.json(setup
      ? { code: "unconfigured", error: "traffic cache setup required" }
      : { error: "traffic cache unavailable" }, {
      status: 503, headers: { "cache-control": "no-store" },
    });
  }
}

# Sharing traffic across server instances

The optional Redis integration coordinates [`/api/traffic`](../app/api/traffic/route.ts) across instances. **It needs a configured database to take effect.** With both settings absent, Sector makes no Redis requests. It keeps the existing per-process cache, in-flight sharing, cooldown and five-second Vercel CDN policy.

## Deployment

1. Choose a dedicated [Upstash Redis database](https://vercel.com/docs/redis) near the functions, with one primary and [eviction disabled](https://upstash.com/docs/redis/features/eviction). Use the same database for every instance sharing an adsb.lol quota. Isolate test environments from production data and quotas.
2. Set `TRAFFIC_REDIS_REST_URL` to the HTTPS origin supplied by Upstash (`https://<database>.upstash.io`) and `TRAFFIC_REDIS_REST_TOKEN` to its server-side read/write REST token. The [scripts](../app/api/traffic/shared.ts) use `EVAL`, `GET`, `SET`, `DEL` and `PTTL`. Keep tokens out of client variables and repository files. `ADSB_LOL_API_KEY` is separate and only goes to adsb.lol. Both clients reject redirects.
3. Redeploy all instances. Check that successive identical queries within five seconds preserve `fetchedAt` and show no `trafficCache` warnings. A CDN hit alone cannot verify Redis. Check the database’s aggregate command metrics during an uncached request. Review [adsb.lol’s allowance](https://www.adsb.lol/docs/open-data/api) and Redis usage costs before scaling.

## Behavior and failure modes

- Nearby views are rounded up to a shared circle before the cache, the store and the provider see them. Each reply contains only the aircraft in the requested area. A request for another area waits up to two seconds for its turn inside a process before receiving 429. See the [measurements](experiments/traffic-sharing.md).
- [Vercel Runtime Cache](https://vercel.com/docs/runtime-cache) is regional. Sector uses [atomic Redis scripts over HTTPS](https://upstash.com/blog/lua-scripting-on-upstash-redis-atomic-operations-over-http) to coordinate different viewport queries on one primary. A cache hit consumes no provider call. Identical concurrent misses can recheck after 150 ms and a further 350 ms. Busy callers receive HTTP 429 and `Retry-After`.
- A 15-second reservation limits upstream work to one request in flight. Only its owner can publish a result and release it. The shared gate enforces a one-second minimum between starts. An upstream 429 sets the provider’s cooldown or a fallback starting at 30 seconds and doubling to five minutes. A successful fetch resets backoff. This does not count daily requests.
- Partial configuration, invalid data or Redis failure on a miss returns HTTP 503 without bypassing coordination. Review the server settings, token permissions and availability. Removing **both** variables and redeploying restores independent process limits, which can increase traffic. A crash or lost write after a provider 429 can leave other workers unaware of that cooldown once the reservation expires. [Replication and failover](https://upstash.com/docs/redis/features/consistency) can also affect coordination.
- Redis receives a hash of the normalized query, public aircraft data including positions and identifiers, timestamps, ownership tokens and cooldown state. The hash can reveal a guessed viewport. No listener IP, audio, transcript or adsb.lol credential is included in these records. A snapshot expires at `fetchedAt + 5 seconds`. Workers reject old or future snapshots and only pass remaining whole seconds to the CDN. Keep clocks synchronized. Backoff state expires an hour after a cooldown. Provider logs and backups may have separate retention.

## Local verification

With Redis 7’s `redis-server` and `redis-cli` on the path, run the integration suite on a machine that permits private Unix sockets.

```sh
SECTOR_TEST_REDIS=1 npm test -- app/api/traffic
```

Each integration test starts its own temporary Redis process with TCP and disk persistence disabled. Two independent route instances use real Lua scripts. The tests substitute a local command adapter for hosted REST and synthetic aircraft for the live feed. Ordinary `npm test` covers the HTTP contract and process-only behavior without starting Redis.

# Verify shared traffic across instances

SEC-006 · 24 December 2026 · Sector `3d1e00a` · **Operator plan only.** The [local Redis study](experiments/redis-local.md) used independently loaded handlers on a private socket. Hosted REST, CDN routing and production sharing remain unverified. No production calls, configuration change or deployment here.

## Before any request

Prefer authorized observation of an existing pair. An active check needs separate approval for one deployment, operator, window, test area and worst-case cost.

- Confirm synchronized clocks and [shared configuration](traffic-cache.md) across the quota group. Check both settings by presence, one dedicated primary, eviction off, provider entitlement and request and cost headroom after normal demand. Avoid outages, cooldowns and rollouts.
- Require unsampled origin and outbound traces with stable runtime identity, plus Redis command metrics with known resolution, scope and lag. Request IDs join spans. Two IDs, regions or edge locations cannot establish separate workers. [Warnings](../app/api/upstream.ts) suppress repeats and omit successes. Missing evidence or unknown headroom means **stop as inconclusive**.
- Limit the whole check to **two sequential GETs in 30 seconds**, up to two adsb.lol attempts and eight Redis REST submissions. Per [store call](../app/api/traffic/shared.ts) allow up to three CLAIMs including pending retries and one FINISH. Budget nested Lua commands too. No operator retries, polling clients, cache busting, scaling, direct database calls or new logging.

## One pair

1. Choose two ordinary `/api/traffic` views. Check offline that rounding radius up to whole nautical miles and applying [sharedArea](../app/api/traffic/area.ts) gives the same provider circle. Nearby views can have distinct CDN keys and differently filtered aircraft.
2. Note quiet Redis counters. Issue A once. The required fill is origin 200 with successful CLAIM, provider fetch and FINISH in order. Stop on a known warm response. Validate delayed traces retrospectively.
3. After A completes, start B once between one and two seconds after A’s raw JSON `fetchedAt`. Skip if timing is uncertain or late. Let routing choose the worker. Wait for metrics to settle.
4. Privately correlate status, edge disposition (including `x-vercel-cache` if present), invocation, worker, origin times, exact `fetchedAt` and outbound counts. Reconcile Redis deltas with attributed script spans. A coarse aggregate alone cannot locate a read.

## Classify B

| Evidence after A’s fill | Verdict |
| --- | --- |
| Confirmed edge hit with no origin invocation | CDN reuse only |
| Origin 200 on A’s worker, same fresh stamp, no store or provider call, no overlapping work | Process hit. Concurrent requests can share a pending promise. |
| Origin 200 on another worker, same fresh stamp, one successful CLAIM, zero provider calls, metrics consistent with three successful EVALs across the pair | **Cross-instance hit for this sample.** The [route](../app/api/traffic/route.ts) checks memory before Redis. Only a store hit returns this picture without another fetch. |
| Second provider call | Another attempt. Stop and investigate. |
| Missing spans, mixed builds, conflicting edge signals, other writers or uncertain attribution | Inconclusive |

**Synthetic hit.** X stamps A at T and answers at T + 120 ms. Y answers B at T + 1,600 ms with the same T. X made two successful EVALs around one provider call. Y made one EVAL and no provider call. Both reached origin. An isolated EVAL counter rose by three. This passes.

**Inconclusive variant.** Remove Y’s instance ID and outbound spans. Equal timestamps, speed and the same counter increase could reflect local reuse and unrelated database activity.

Check age at the worker. Valid age is 0–4,999 ms. In the example the remaining CDN allowance falls from four whole seconds to three. At 4,999 ms there is no CDN allowance. The edge may consume `Vercel-CDN-Cache-Control`. Record [Date and Age](experiments/traffic-positions.md#clock-estimate) availability. Client receipt time and rounded headers cannot resolve the boundary.

## Stop and recover

Stop on non-200, timeout, future, stale or malformed data, warnings, quota pressure, extra traffic or exposure. Honor `Retry-After`. Cancel probes and account for work already dispatched. Never clear keys, leases or cooldowns. The check changes no settings. Escalate regressions for separately authorized restoration of the known-good revision and paired settings across workers. Removing both settings restores independent process limits and may multiply traffic.

**Shared cooldown needs separate passive evidence.** Never provoke throttling. Look for a natural provider 429 on X with successful limited FINISH. On Y require another uncached area, one CLAIM returning a gate wait above one second, no intervening writer, 429 with compatible rounded-up `Retry-After` and no provider call. A one-second wait can be spacing or contention.

Retain only relative times, X/Y aliases, status, counts, same-area and same-stamp flags and verdict. Omit coordinates, hashes, URLs, raw headers, request IDs, secrets, payloads and aircraft data. Discard working records per approved policy.

**Offline check.** Node 22.24.0 and Redis 7.0.15 passed 43 targeted tests including four [private-socket cases](../app/api/traffic/redis.test.ts). A synthetic decision check covered 22 pairs and ten cooldown cases, including missing attribution, the expiry boundary and one-second contention.

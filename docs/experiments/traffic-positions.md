# Aircraft positions and device clocks · 2026-12-23

Are aircraft drawn where they are, and does a wrong device clock hide them? Baseline `8262dcd`. All traffic is synthetic. No live provider requests.

## Findings

**Projection ignored the report's age on arrival.** A 10-second-old report at 120 knots was drawn 0.33 NM behind, and a 20-second-old report at 250 knots 1.39 NM behind. Projecting by the full age removes that error in straight flight.

**The device clock decided what expired.** With the feed lost after one report that was already a second old, contacts should last another 29 seconds. Map and callsign matching gave the same result.

| Device clock | Before | After |
| --- | --- | --- |
| Correct | 29 s | 29 s |
| 15 s fast | 14 s | 28 s |
| 29 s or 2 min fast | Never shown | 28 s |
| 10 s slow | 39 s | 29 s |
| 2 min slow | **149 s** | 29 s |

A slow clock was the less visible fault. It kept silent aircraft on the map and offered them as callsign candidates for minutes.

## Turns and a cap on projection

`node scripts/traffic-projection.mts` compares policies with a refresh every 10 seconds. Mean error in NM for reports 10–20 seconds old:

| Flight | Before | Full age | 10 s cap | 15 s cap | 20 s cap |
| --- | --- | --- | --- | --- | --- |
| Pattern, 90 kt, 6°/s turns | 0.37 | 0.10 | 0.25 | 0.17 | 0.12 |
| Vectors, 180 kt | 0.75 | 0.08 | 0.48 | 0.28 | 0.14 |
| Cruise, 450 kt | 1.87 | 0.00 | 1.19 | 0.62 | 0.21 |
| Circling, 100 kt, 12°/s | **0.30** | 0.65 | 0.40 | 0.51 | 0.60 |

**Negative result.** Straight projection makes an old report worse during continuous steep circling. Before, the marker stayed nearer the circle by accident. A cap softens that case and gives up accuracy everywhere else, so there is none beyond the existing 30-second expiry. Estimating turn rate from successive reports is untested.

## Clock estimate

[`clockOffset`](../../lib/trafficClock.ts) uses the picture's `fetchedAt` and the response's `Date` and `Age`. It bounds the estimate using the request and response times. With an original `Date` but no `Age`, it tolerates up to five seconds of possible cache age before inferring a fast clock. A first cached response with both significant skew and a missing `Age` can still bias the estimate by the cache delay.

- A correction leaves up to about a second plus connection time. While a CDN hit is the only evidence, it can leave up to about seven seconds. A fast clock then expires contacts early and a slow one late.
- A wall clock change of more than one second relative to elapsed time clears the displayed and matching snapshots and invalidates a response spanning the change. Poll spacing and cooldowns use elapsed time.
- Without `Date` a slow clock is still corrected and a fast one behaves as before.
- [Tests](../../lib/trafficClock.test.ts) cover both ways a CDN may treat `Date`. The deployed CDN's headers were not checked.

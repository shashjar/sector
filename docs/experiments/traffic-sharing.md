# Sharing live traffic between viewers · 2026-12-23

Can one server process serve more people without refusing them, and should a still map refresh every 5 seconds instead of 10?

## Method

[The simulation](../../app/api/traffic/sharing.sim.test.ts) runs the real `watchTraffic` polling and the real route on a fake clock. Baseline is `1da6ebe`. Each case has a 30-second warmup and 600 sampled seconds with three seeds. The synthetic provider answers in 200–600 ms, and each network leg takes 20–80 ms. Nothing contacts adsb.lol. Radii are 25–55 nm, or 30 nm in the spread-out case.

```sh
SECTOR_TRAFFIC_SIM=1 npm test -- app/api/traffic/sharing.sim.test.ts
```

To repeat the baseline, copy that file into a checkout of `1da6ebe`.

The grid-only, grid-size and 5-second results come from a parameter sweep on a simplified copy of the route in the same harness. That sweep is not in the repository. Its unmodified case matched the real route's refusals and call counts at every size tested.

## Shared areas and a short hold

Before → after. "Never served" is the share of viewer time with no traffic picture yet.

| Viewers | Refused | Provider calls per hour | 95th percentile age | Never served |
| --- | --- | --- | --- | --- |
| 1, any place | 0% → 0% | 360 → 360 | 9.4–9.8 s → same | 0% → 0% |
| 5, one metro | 20% → 0% | 1440 → 1122 | 9.6 → 9.1 s | 20% → 0% |
| 10, one metro | 44% → 0% | 2040 → 1470 | 42.8 → 8.9 s | 33% → 0% |
| 20, one metro | 65% → 0% | 2507 → 1817 | 153.5 → 8.7 s | 44% → 0% |
| 10, three metros | 44% → 1% | 2040 → 2120 | 42.8 → 9.1 s | 33% → 0% |
| 20, three metros | 65% → 2% | 2507 → 2821 | 153.5 → 8.9 s | 44% → 0% |
| 10, 60 nm apart | 34% → 5% | 2400 → 3440 | 59.8 → 10.4 s | 17% → 0% |
| 20, 60 nm apart | 60% → 50% | 2874 → 3577 | 329.2 → 40.0 s | 37% → 0% |

- **The grid alone does not help people looking at different places.** Refusals stayed at 34% and 60% for 10 and 20 viewers 60 nm apart. It helps when views overlap.
- Browsers poll on a fixed beat, so the same person could be refused every time and never see traffic. Holding a request for up to two seconds removes this in every simulated case. It serves people who previously got nothing, so calls rise when areas are far apart.
- Shared circles double in size with centers half a radius apart. Finer grids shared less. Coarser ones fetched more area for no gain. The provider returns about two to four times the requested area. Sector filters it before replying.

## Refreshing every 5 seconds

Reproduced: a snapshot is about 4.7 seconds old at the next poll, so every second request reuses it. Expiring after four seconds fixes the beat. For one viewer mean age falls from 4.9 to 2.4 seconds and calls rise from 360 to 720 an hour. Without the hold, 10 viewers 60 nm apart go from 34% to 64% refused.

[adsb.lol's daily allowance](https://www.adsb.lol/docs/open-data/api) (checked 2026-12-23) is 500 requests without a key, 1,000 on a free key, 7,200 for feeders and up to 360,000 for sponsors. One open map would use the keyless allowance in about 42 minutes instead of 83, and the feeder allowance in 10 hours instead of 20. **Not changed.** It depends on the production key's allowance.

## Limits

This is a simulation of one process, not production. Real timers drift, so permanent refusals may be less absolute. Several server instances share only through the [optional store](../traffic-cache.md). With that store on, the hold covers contention inside a process, but a wait imposed by the store is still an immediate refusal. No run measured provider latency, payload size, daily quota or CDN behavior.

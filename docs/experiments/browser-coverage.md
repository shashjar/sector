# Which browser checks run?

**SEC-019 · 24 December 2026 · `cecd8af`**. Changing [FlightRoom.tsx](../../app/practice/flight/FlightRoom.tsx) alone selected 16 files and **zero flight cases** among 60 tests, even with flight enabled. Explicitly listing the five route files found **28** in that profile.

This offline audit counted Playwright registrations. Two [selector checks](../../scripts/test_agent_queue.py) passed. No builds, browser runs, services or workflow changes.

## Selection

[Pull requests](../../.github/workflows/checks.yml) lint, run Vitest and Python checks, build once with both previews off, then use [verify.py](../../scripts/verify.py) against the merge’s first parent. Chrome uses two workers within a 30-minute job.

- **Baseline** covers `practice` (7), `replay` (5), `student` (1) and `transcript` (3).
- **Affected** adds overlapping path rules, practice sections and edited specs. Each direct spec edit selected its own file. Playwright config, `tests/clips.ts` and `tests/fixtures/` select all.
- **Extended** Monday and manual runs select all 89 top-level specs. Default discovery registered 269 cases in 86 files. Flight enabled registered 288 in 89. Both flags registered 290 in 89, matching unfiltered discovery.

Playwright `--list` results below use the verifier’s exact filter for each synthetic edit and include the baseline.

| Changed path | Files | Cases | Selected examples |
| --- | ---: | ---: | --- |
| `app/practice/traffic/TrafficRecall.tsx` | 23 | 78 | traffic-recall, traffic-zoom |
| `app/api/wx/route.ts` | 7 | 19 | weather, radar, compact |
| `components/scope/Scope.tsx` | 12 | 31 | map, map-recovery, map-pick |
| `components/scope/useSegmenter.ts` | 12 | 30 | interrupted-listening, listening |
| `tests/bookmarks.spec.ts` | 5 | 18 | bookmarks |
| `components/practice/usePracticeVoice.ts` | 20 | 75 | atis, readback-drill, both traffic drills |
| `components/shell/compareWords.ts` | 5 | 20 | listen-first |
| `app/practice/taxi/page.tsx` | 8 | 26 → 28 | taxi changes from one 404 guard to three workflows with taxi enabled |

[0845bf4](https://github.com/shashjar/sector/commit/0845bf4) added all four voice specs above for both the hook and RadioHeader. Compared with its parent, TrafficRecall gained both traffic drills, `lib/practice/readback.ts` gained readback-drill, compareWords gained listen-first and useSegmenter gained interrupted-listening.

## Gaps

**Since the audit.** [3001005](https://github.com/shashjar/sector/commit/3001005) skips the seven ramp workflows when the preview is off. `--list` still counts tests skipped at run time. The figures below describe the audited commit.

**Route guards.** Default [flight-room](../../tests/flight-room.spec.ts) registered one 404 check and one private adapter. Radio, parked and seat registered zero. Even a direct seat edit in `a3966cf` lost the power-cycle checks. Seven [ramp](../../tests/flight-ramp.spec.ts) cases including the draft repair from `96c4b9e` expected “First call” on the [closed route](../../app/practice/flight/page.tsx). Guard those seven separately. With flight enabled the counts were room 5, radio 5, parked 7, seat 4 and ramp 7.

**Shared files.** Testing each of 460 tracked production paths under app, components and lib (`.ts`, `.tsx`, `.css` excluding tests and declarations) left 27 paths at baseline, including SessionBookmarks and Measurement. Across all 460, the selector missed all 25 flight specs, bookmarks, measure and saved-airports. Changing savedAirports triggered map checks. [Mount](../../tests/flight-fixture/mount.ts) and [isolation](../../tests/flight-fixture/isolation.ts) have 21 and 25 direct spec importers respectively. Both selected only baseline. Global CSS missed flight reflow and traffic-zoom.

**Map startup.** [Airport](../../tests/airport.spec.ts) delays the directory, fails it and retries with no reports. [Map](../../tests/map.spec.ts), [link](../../tests/map-link.spec.ts) and [recovery](../../tests/map-recovery.spec.ts) still expect KSQL weather or details within five seconds. A `useWeather.ts` edit misses all four. Add delayed directory success with synthetic KSQL weather while tiles lag. [Map pick](../../tests/map-pick.spec.ts) retries clicks for five seconds. Compare [First listen](../../tests/first-listen.spec.ts), which checks one click and its result within eight.

## Recommendation

Add a FlightRoom selector regression requiring the two default room cases and all five files in an explicit [matching preview build](../testing.md). Retain the 404 check. Reserve a second build for preview work and measure elapsed time against the job limit before expanding it.

Reproduce discovery at the audited revision with both flags initially unset. Substitute any table path in the first command.

```sh
SECTOR_FLIGHT_PREVIEW=1 python3 -B - <<'PY'
from pathlib import Path
from subprocess import run
from scripts.verify import selection
specs = {p.name.removesuffix(".spec.ts") for p in Path("tests").glob("*.spec.ts")}
names = selection(["app/practice/flight/FlightRoom.tsx"], specs)
run(["node_modules/.bin/playwright", "test", "--list", "/(" + "|".join(sorted(names)) + r")\.spec\.ts$"], check=True)
PY
node_modules/.bin/playwright test --list 'flight-(room|radio|parked|seat|ramp)\.spec\.ts$'
SECTOR_FLIGHT_PREVIEW=1 node_modules/.bin/playwright test --list 'flight-(room|radio|parked|seat|ramp)\.spec\.ts$'
```

# Finding your way around Sector

Start with the behavior being changed and follow one data path. See [decisions](../DECISIONS.md) for rationale and [providers](providers.md) for disclosure and retention.

| Behavior | Entry and data path | Critical boundary |
| --- | --- | --- |
| Map and selection | `app/page.tsx` → `components/Cockpit.tsx` → `components/scope/Scope.tsx` and shell panels | Panning or choosing an airport must not retune a receiver |
| Radio | `useTuner.ts`, `radio.ts` → browser decoder → `public/worklets/` → `useSegmenter.ts` → `useReplay.ts` | Capture and listening volume differ. Release audio URLs on eviction and retune. `ReplayBar` stores a single offset keyed to the selected clip and seeks through the existing player |
| Recognition | `components/scope/useTranscripts.ts` → `app/api/transcribe/` → `app/api/ground/` → `components/shell/TransmissionCard.tsx` | Clip-time candidates and original wording survive retries. Reject late replies |
| Flagged calls | `recentCallsigns.ts` → `components/shell/filterTranscript.ts` → `TranscriptSearch.tsx` | Search original words only. Never restore derived matches. Replay the full clip |
| Listen first | `components/shell/ListeningExercise.tsx` → `compareWords.ts` | Compare against the original AI transcript. Keep corrected wording, replay and flags available |
| Traffic | `useTraffic.ts` → `app/api/traffic/` → `lib/adsb.ts` → interpolated positions and `lib/candidates.ts` | Preserve fetch time, corrected once for a wrong device clock (`lib/trafficClock.ts`), and discard expired contacts. `AircraftPanel` compares the selected symbol coordinates against the raw report. Shared quota requires a configured store |
| Weather | `useWeather.ts` → `app/api/wx/` → `lib/metar.ts`, `lib/taf.ts` → WeatherBar | Use the airport directory for the viewport and selection together. Repaint late map tiles from the last valid observation. |
| Charts | `scripts/frequencies.md` → `public/data/` and `next/` → `lib/nasr.ts` → chart layers and airport panel | One snapshot per session, chart and frequencies advance together |
| Training | `app/practice/page.tsx` → exercise route + `lib/practice/` | KSQL uses `components/practice/`. Saved attempts snapshot historical material. Keep private inputs local |
| Taxi review | `app/practice/taxi/` → `lib/practice/taxi/` | One server-side preview flag gates both navigation and the route. Keep attempts in memory and reveal the reference only after comparison |
| Radio practice | `app/practice/{atis,readback,traffic}/` → `lib/practice/` + `components/practice/usePracticeVoice.ts` | Fictional scripts, local voice or text, temporary attempts. No receiver or microphone |
| Analytics | `app/PageAnalytics.tsx` → `lib/pageView.ts` | Explicit static paths only. No shared map or learner data |

Unqualified hook filenames in the table live under `components/scope/`. Keep pure calculations near their tests. Prefer separate exercise routes with local UI, domain functions, fixtures and a browser spec. Follow one sibling exercise through navigation, storage disclosure and mobile return flow before adding a route.

## Flight rehearsal

The [session clock](../lib/practice/flight/session/index.ts) keeps simulated events and their evidence in order. Start at the [worked contract](product/flight/contracts.md#using-the-clock). Keep controller issuance, what the radio delivered, the pilot’s own words and physical movement distinct. The clock has no browser, audio, storage or live provider dependencies. See the [design decision](decisions/012-chair-flight.md), [integration checks](product/flight-verification.md) and [work sequence](product/flight-queue.md).

The [flight room](../app/practice/flight/FlightRoom.tsx) owns each rehearsal from explicit entry to exit. Register the local lesson and optional adapters at the [client boundary](../app/practice/flight/Radio.tsx). Live adapters receive only a pilot-visible projection. Review gets history with no command channel. Follow the [isolated mount example](../tests/flight-fixture/README.md) for synthetic variants. The in-memory bundler is a test dependency only.

## Parallel work

Reserve exact files or directories in the brief. Separate validator and UI contracts before dispatch. One integrator owns shared navigation, analytics decisions and provider documentation for a group of related changes. Coordinate Cockpit, Scope, TranscriptPanel, TransmissionCard and global CSS explicitly. Keep generated releases and lockfile changes in dedicated assignments.

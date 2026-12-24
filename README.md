# Sector

Sector is an application that provides airspace, live traffic, radio frequency, and weather information on one map. It's a tool built for pilots, controllers, flight instructors, and aviation enthusiasts.

---

## The problem

Aviation information is spread across many different sources, e.g. FlightAware for live traffic, LiveATC for the radio, and aviationweather.gov for METARs. Additionally, student pilots can experience difficulty parsing all that information.

## The insight

General speech models mangle ATC audio, and they fail hardest on exactly the token that matters. Callsigns are rare, spelled-out, phonetic sequences delivered fast over a compressed channel.

**But the callsign isn't unknown. It's on screen.** ADS-B tells you exactly which aircraft are near the field right now. The airport database gives you the runways. Every one of those is a hard constraint on what a controller or pilot could possibly be saying.

## How it works

**Airport search** opens in the upper-left corner of the map. Leave it empty to browse receivers grouped by airport, or type an identifier, name or city such as `KSFO`, `SFO` or `San Francisco`. Use the up and down arrows to highlight an airport or feed, Enter to select it and Escape to close the list. Selecting an airport opens its details and keeps the current audio playing. Selecting a feed tunes it. **Recenter** in the bottom bar takes you back to the tuned airport.

Search for `BOS ground` or `KBOS 132.225` to narrow the choices. A frequency search favors dedicated receivers. In airport details, **More receivers** shows additional sectors. Select a highlighted FAA frequency to listen. **Mix** means you may hear other channels on the same receiver. The [receiver catalog](lib/receiverCatalog.ts) is curated from LiveATC listings, so availability can change between reviews.

**Audio** streams directly from LiveATC over HTTPS when you tune a receiver. LiveATC sees your IP address. The request omits credentials and the referrer. Sector reconnects if the stream ends or stops delivering valid MP3 frames for 15 seconds. Where available, Sector tries a backup covering the same channels before slowing down retries.

The browser loads `mpg123-decoder` on demand and sends the decoded samples through an `AudioWorklet` to the speakers. The worklet splits speech into replayable clips. With transcription enabled, Sector sends those clips to the transcription service. Replay-only mode keeps new clips in the browser, even if you later re-enable automatic transcription. To send just one, choose **Transcribe clip…** and confirm **Send this clip**. A retry for failed traffic matching uses existing text and the captured airport context without resending audio.

**Transcription** is deliberately unassisted — the speech model gets audio and nothing else, no vocabulary hints.

**Grounding** takes that text plus the aircraft actually in range and returns a typed transmission: speaker, callsign, corrected text, and structured instructions. Whatever callsign it returns is then checked against the candidate set server-side. Anything outside the set is rejected and the card renders as *Unmatched*.

**Aircraft history** opens when you click a target, its data block or a linked callsign in the transcript. Each verified flight ID or registration maps to the ADS-B address recorded when the clip arrived. Uncertain matches stay in the transcript. The history shows matching turns from the last 60 clips on the receiver, even after tracking ends. Replay plays the whole clip and lowers live audio to 15% while capture continues at full level.

**Traffic** polls ADS-B for the viewport. Select a target to see the age of its position report. **Last reported position** means the symbol is at the reported point. **Estimated map position** means Sector has moved the symbol forward using the reported track and groundspeed. Open the label for details. The estimate assumes straight flight and can miss turns. A dot indicates an unknown track.

Traffic requests are spaced at least five seconds apart in each visible tab.
The server shares identical in-flight requests, caches pictures for five seconds,
and spaces upstream calls at least one second apart. Provider rate limits pause
requests using `Retry-After`, or exponential backoff starting at 30 seconds when
that header is absent. Cached pictures retain their original timestamps so old
contacts fade out normally. The cache and cooldown are per server process;
multiple production instances need a shared limiter/cache to enforce one quota
across the deployment.

**Weather** comes from NOAA already decoded — no METAR parser — and is shown against runway alignment, because "favors runway 30" beats `30011KT` for anyone not already fluent.

## Radio practice and listening

Open **Flight practice → Radio & traffic**. Try [copying an ATIS](app/practice/atis/), [reading back instructions](app/practice/readback/) or [reconstructing a traffic picture](app/practice/traffic/). Each exercise uses a fictional script with a text option. Choose **One line at a time** in ATIS to replay a phrase while you write. Playback needs a local English device voice. No microphone or provider account is required.

After flagging an error, open **Search transcript → Flagged by me** to find that recording. Search the original words, even if the AI suggested a different callsign. Replay still plays the entire clip. If the last flag disappears, use **Clear** to see all calls again.

To repeat part of a call, select **Mark** during replay. **Play from** starts at that offset once at your chosen speed. The main Play button still starts at the beginning. The mark stays after playback ends. It disappears when you clear it, select a different clip or close the playback bar.

For a self-check with a receiver, open **Listen first**, write what you heard, reveal the text and select **Compare words**. Underlines identify wording differences with the original AI transcript. Check them against the audio. The comparison does not grade your answer.

The [fictional taxi route](docs/product/taxi.md#run-a-local-review) is available for instructor review with `SECTOR_TAXI_PREVIEW=1 npm run dev`. Under **Skills & review**, choose **Taxi route**. Trace one segment at a time, mark a stop and compare with the script. Leaving clears the attempt. Normal builds omit the exercise.

For the [parked Ground rehearsal](tests/flight-fixture/README.md#fly-the-short-radio-exercise), run `SECTOR_FLIGHT_PREVIEW=1 npm run dev` and open `/practice/flight` directly. Use the arrow keys to [choose a lesson](tests/flight-fixture/README.md#choose-a-lesson). In **First call**, ask for taxi, clarify your position and try a readback without the hold. Repair the call and try again. In [Busy channel](tests/flight-fixture/README.md#work-a-busy-channel), copy weather on a second radio, request a repeat after an interruption and use your own notes to explain the changed stop. Both exercises leave the airplane parked.

To fly, choose **[Local flight](tests/flight-fixture/README.md#fly-beyond-the-hold)**. Work the taxi yourself or start with the supplied example at Bravo. Take the runway only on Tower's instruction. Depart west, [plan a return](tests/flight-fixture/README.md#return-to-alder-bend) and decide when you need another circuit. To [continue through shutdown](tests/flight-fixture/README.md#continue-through-shutdown), choose an exit on **Card** before landing. The simulated pilot handles rollout. You confirm the stop, work the handoff to Ground and brief the taxi back. **Arrival prep** offers a [short radio and workload exercise](tests/flight-fixture/README.md#prepare-the-arrival-in-cruise) from quiet cruise.

For a slower look at the controls, choose **[Left seat](tests/flight-fixture/README.md#call-from-the-left-seat)**. Try transferring a frequency without changing the transmitter. **[Ramp to hold](tests/flight-fixture/README.md#taxi-to-the-hold)** adds the taxi diagram, steering and a run-up.

To plan farther ahead, start in cruise over Dam. Try a change of destination in **[Cross-country](tests/flight-fixture/README.md#fly-to-a-second-field)** or choose **[Landing practice](tests/flight-fixture/README.md#fly-out-for-landings-and-come-home)**. Prepare the second radio and decide when to copy the weather. At Alder Bend choose **Card → At touchdown → Echo** before landing to continue to West ramp. Check the fuel, then decide whether to shut down, request another circuit or fly home. For time to think between decisions, choose **Text steps** at setup. **Resume** enables controls and **Advance** moves the clock.

These fictional exercises use typed calls and keep attempts in memory. The normal build returns 404. Instructor review is outstanding.

## Developing Sector

The [roadmap](ROADMAP.md) explains priorities. The [backlog](TODO.md) maps user needs to assignments. For a specific task, match the SEC ID in [GitHub issues](https://github.com/shashjar/sector/issues) to the [queue](docs/agents/queue.md). Run `npm run agent -- show SEC-012` with the relevant ID for its brief, context and checks.

Read the [working agreements](AGENTS.md) and [current handoff](PROGRESS.md) before [dispatch](docs/agents/workflow.md). See [development](docs/development.md) for setup and [verification](docs/testing.md) for checks.

The [chair-flight plan](docs/product/chair-flight.md) and [milestone index](docs/product/flight-queue.md) take the parked exchange through a full flight. The [cockpit and lesson example](docs/product/cockpit.md) shows how a student could practice preparing for arrival during cruise. The [handoff](PROGRESS.md) distinguishes what works today from later stages.

## Running it

```bash
npm install
npm run dev
```

Needs `AI_GATEWAY_API_KEY` in `.env.local` for transcription and grounding. Other features can run without a key.

Traffic is subject to [adsb.lol request quotas](https://www.adsb.lol/docs/open-data/free-adsb-api). For sustained use, set `ADSB_LOL_API_KEY` in the server environment to a key with sufficient allowance. The keyless limit of 500 daily requests per IP covers roughly 42 minutes of uninterrupted five-second polling from one uncached view. Identical public snapshots can be shared by Vercel’s CDN for up to five seconds. Changed map views may require different queries. Sector honors provider cooldowns and expires old positions during outages. See [sharing traffic across instances](docs/traffic-cache.md) for optional Redis configuration and failure behavior.

```bash
npm test          # vitest
npm run lint
npm run build
npm run build:airspace   # regenerate airport/runway data from OurAirports
python3 scripts/build-frequencies.py 2026-11-26   # rebuild from a dated FAA cycle
```

These optional AI Gateway settings show the defaults. [The model evaluation](scripts/speech/follow-up.md) covers the tradeoffs and the remaining speech migration.

```
TRANSCRIBE_MODEL=openai/gpt-4o-transcribe
GROUND_MODEL=anthropic/claude-haiku-5.5
```

## Layout

```
app/api/          route handlers — traffic, weather, transcribe, ground
components/scope/ the map, and the hooks that feed it
components/shell/ weather bar, transcript panel, tuner bar
lib/              domain logic, all of it unit-tested
public/worklets/  the audio segmenter
scripts/          airport data build
```

## Stack

Next.js 16 · React 19 · MapLibre GL · AI SDK 7 through Vercel AI Gateway · Turf · Tailwind · Vitest

Data: [adsb.lol](https://adsb.lol) (ODbL) · [NOAA Aviation Weather Center](https://aviationweather.gov) · [OurAirports](https://ourairports.com) (public domain) · FAA Aeronautical Information Services · Esri ArcGIS Online · [LiveATC.net](https://liveatc.net)

See [Data flows and provider review](docs/providers.md) for external services, retention, attribution and the authorization assumed for LiveATC integration. Use the synthetic fixtures for routine testing.

### Transcript accuracy

[Eight fixed synthetic calls](scripts/speech/README.md) compare the speech model’s original wording with the displayed text and verified aircraft and runway labels. Run `node scripts/speech/score.mts` to inspect the recorded baseline without using a model.

### Browser tests

Run `npx playwright install chromium`, then `npm run build` and `npm run test:browser`.
Set `CHROME_CHANNEL=chrome` to use an installed Chrome, or `SECTOR_URL` to test
a running server. The listening regression uses intercepted services and a
synthetic tone. Regenerate the fixture with

```bash
ffmpeg -f lavfi -i 'sine=frequency=440:sample_rate=22050:duration=1.5' -af 'apad=pad_dur=0.75' -b:a 16k -write_xing 0 tests/fixtures/tone.mp3
```

### Extended audio test

With Sector running, use Node 22.18+ and the browser setup above. This optional check injects a repeating MP3 tone into the real receiver decoder, closes the stream regularly and exercises reconnects, retuning and replay. It intercepts provider requests. It checks WAV URL counts and visible rows each minute, then verifies eviction on the final retune. The JavaScript heap samples exclude browser processes, native audio buffers and GPU memory. The results do not measure real feed uptime.

```sh
SECTOR_URL=http://127.0.0.1:3000 CHROME_CHANNEL=chrome node scripts/audio-soak.mts
```

The default is 130 minutes. Set `SOAK_MINUTES=1` for a quick check with more frequent drops. Omit `CHROME_CHANNEL` for Playwright Chromium.

### Live smoke test

With Chrome installed and Node 22.18 or newer, run `npm run test:live` to check
[production](https://sector-sandy.vercel.app). To check a running local server,
use `SECTOR_URL=http://127.0.0.1:3000 npm run test:live`. This opt-in command
runs separately from the unit and browser suites.

The test checks for a KSFO METAR no more than 75 minutes old, at least one
live Bay Area contact and about three seconds of decoded KSQL Tower audio.
On an offline receiver response (404 or 410), it warns and tries KOAK once.
To check one specific catalog entry instead, set its primary mount name,
for example `SECTOR_TEST_RECEIVER=kbos1_twr npm run test:live`.
A quiet frequency can pass. Any failed check exits nonzero.

This contacts real providers, including LiveATC, which sees your IP address.
The isolated Chrome session switches to replay only before tuning and blocks
model uploads throughout. It saves no recordings, transcripts or screenshots.
Avoid simultaneous listeners and allow provider cooldowns before retrying.

### Airport frequencies

The airport panel uses a dated FAA snapshot for study. It includes NAV-band
weather broadcasts and military ATIS where published. Only civil COM channels
are supplied to transcript matching. See the [frequency audit and rebuild guide](scripts/frequencies.md)
for coverage, exclusions and sources.

### Aeronautical data

The chart overlay uses the [FAA 28-day NASR subscription](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/).
Chart and frequency data switch together. See the [cycle refresh instructions](scripts/frequencies.md#two-cycle-release).
The dataset omits operating schedules, special-use airspace,
temporary restrictions and some fixes. Use current official charts for navigation.

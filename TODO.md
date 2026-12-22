# Ideas for Extensions/Improvements to Sector

This is a living list of features I've built and things I'd like to add or improve in Sector.

## Priorities across the product

Start here when choosing what to work on next. Within each section, open tasks run from highest to lowest priority. Completed work stays with its feature.

1. [x] [Search for an airport](#map) and [browse available receivers](#receiver-directory-and-coverage)
2. [Limit AI usage and costs](#production-and-costs)
3. [Improve transcript accuracy and show uncertainty](#transcription-and-callsign-matching)
4. [Build the Aeronautical layer](#map)
5. [Expand weather details](#weather) and [airport information](#airport-information)
6. [Add student pilot listening practice](#learning-and-training)

## ATC Audio

- [ ] Show when speech was last detected alongside the connection status
- [ ] Detect persistent background noise that repeatedly triggers transcription and pause automatic uploads until speech detection recovers
- [ ] Add volume and mute controls that leave transmission capture running
- [x] Tune a LiveATC feed, stop listening and reconnect after a dropped stream
- [x] Split the audio into individual transmissions and keep the last 60 around for replay
- [x] Restore live audio in production. All 12 feeds on `sector-sandy.vercel.app` returned `502 feed unreachable` on Dec 21, 2026. Ten streamed locally.
  - [x] Compare the same feed across deployments. KSFO Tower played in the protected preview while production returned `502`.
  - [x] Log stream failures in production and retest. All 12 feeds hit `read ECONNRESET` during the upstream fetch.
  - [x] Try HTTPS from the first request. Production reached `d.liveatc.net`, then the connection to `s1-bos.liveatc.net` reset before Sector could send HTTP headers.
  - [x] Tune KSQL Tower on the deployed site, replay a clip and see its transcript and callsign
- [x] Stream LiveATC directly in the browser and remove `/api/stream/[mount]`
  - [x] Test HTTPS redirects and CORS from production in Chromium and WebKit. Both received audio from 10 of 12 receivers.
  - [x] Verify the AudioWorklet captures speech in both browsers and playback recovers after a dropped connection
- [x] Reconnect after 15 seconds without decoded audio. Keep quiet frequencies connected.
- [x] Show Start listening when playback is blocked and Try again when a feed is unavailable
- [x] Clear audio setup errors on retry and use the receiver name from the catalog without opening a second stream

## Weather

- [x] Label wind-favored runways separately from runways known to be in use
  - [x] Group equally favored parallel runways such as KSFO 28L and 28R and avoid picking a winner in a direct crosswind
  - [x] Show headwind, tailwind and crosswind components for each runway, including gusts. At KSQL, 330° at 8 kt produced about 1.7 kt of crosswind on runway 30 and was labeled “straight down the runway.”
- [ ] Let me pin the weather bar to the airport I'm listening to while I pan around
- [ ] Identify the reporting station and its distance from the selected airport when they differ
- [ ] Expand the weather bar to see the full report
  - [ ] Show the raw METAR alongside decoded conditions and the observation time in UTC and local time
  - [ ] Include temperature, dew point, altimeter setting and cloud layers
  - [ ] Draw the wind direction relative to the runways
- [ ] Show recent METARs and trends in visibility, ceiling and wind
- [ ] Add TAF forecasts where available
- [ ] Add an optional precipitation radar overlay with a timestamp
- [x] Fix stale weather in the weather bar. On Dec 21, 2026, KSQL showed a 134-day-old METAR as VFR and favored runway 30.
  - [x] Investigate cache revalidation and reject observations older than the three-hour lookback window
  - [x] Hide the flight category and runway recommendation when the METAR is stale
- [x] Distinguish incomplete METARs from clear conditions
  - [x] Flag missing visibility or ceiling data when deriving a flight category. A KHAF report with no visibility or published category was displayed as VFR.
  - [x] Show unknown sky conditions when cloud data is missing. Only show clear when the report indicates it.
- [x] Clear old flight category colors when a station stops reporting and flag failed refreshes even if we have a previous METAR
- [x] Color airports by flight category and show the nearest reporting station's METAR, observation age and wind-favored runway

## Transcription and Callsign Matching

- [x] Track aircraft within 15 NM of the tuned airport when I pan away or zoom out too far for map traffic
- [x] Drop matching candidates when their positions expire on the map at 30 seconds, including during failed refreshes
- [x] Clear the previous airport's context on retune and snapshot the originating field and eligible aircraft for each clip
- [x] Reject nearby callsigns that contradict the quoted identifier and preserve the original wording
- [x] Keep rejected callsigns out of the corrected text as well as the callsign badge
- [x] Preserve the raw transcript if matching fails, including network errors and unreadable responses
- [x] Check runway assignments against the field's runways before displaying them
  - [x] Require the spoken number and side to agree with the proposed runway and keep the original wording on failure
- [ ] Check extracted headings, squawk codes, frequencies and other instruction values before displaying them
- [x] Flag ambiguous matches when several nearby aircraft share the same abbreviated callsign
- [x] Show uncertain matches prominently and keep the original wording visible for low-confidence corrections
- [ ] Explain why a match failed without guessing whether the aircraft has ADS-B Out
- [x] Show Ground for KSFO Ground transmissions instead of labeling every controller Tower. Use Controller for mixed feeds.
- [x] Match both flight IDs and registrations when they differ
- [ ] Use recent exchanges on the same feed to resolve abbreviated callsigns
- [ ] Expand airline telephony names and aircraft manufacturer names used for matching
- [x] Transcribe each clip through AI Gateway and allow switching to replay only
- [x] Use nearby aircraft, runways and frequencies to correct transcripts and extract instructions
- [x] Reject callsigns outside the candidate list and show those transmissions as Unmatched

## Aircraft and Traffic

- [x] Select an aircraft on the map to see its callsign, registration, type, altitude, groundspeed, track, vertical speed, squawk and last position update
- [x] Show the selected aircraft's recent controller and pilot exchanges in chronological order with replay for each clip
- [x] Use a dot when an aircraft's track is unknown so it doesn't appear to be flying north
- [ ] Share the traffic cache and rate limit across server instances
- [ ] Draw recent aircraft positions as fading trails
- [ ] Follow a selected aircraft as it moves
- [ ] Filter by altitude, aircraft type, airborne or ground status, and distance from an airport
- [ ] Allow hiding aircraft data blocks and improve label placement in congested airspace
- [x] Show live ADS-B traffic with callsign, altitude, climb/descent and groundspeed
- [x] Estimate positions between updates and fade out stale contacts
- [x] Slow down traffic polling, share identical requests and back off when the provider rate limits us

## Transcript and Replay

- [x] Click a matched callsign in the transcript to highlight the aircraft on the map
- [x] Lower live audio during replay, keep capturing new transmissions and restore the previous volume when replay ends
- [x] Abort in-flight transcription and matching requests on retune, clip removal, unmount or switching to replay-only mode
- [x] Bound the processing queue and show when transcription is falling behind live audio
  - [x] Process two clips at a time and keep up to eight waiting. Leave older overflow clips available for replay.
- [ ] Keep following new transmissions once the list reaches 60 unless I've scrolled up
- [ ] Retry failed clips and allow manual transcription of clips captured in replay-only mode
- [ ] Filter the transcript to one callsign and search by callsign, runway or instruction
- [ ] Let me compare the original transcript with the corrected version side by side
- [ ] Offer replay at 0.5×, 0.75×, 1× and 1.25× speed
- [ ] Add previous and next clip controls, a playback progress bar and seeking within a clip
- [ ] Bookmark transmissions for the current session
- [ ] Let users flag incorrect callsigns and transcript errors
- [x] Drop queued clips and ignore late results after a retune or when a clip falls off the list

## Receiver Directory and Coverage

- [x] List available receivers and let me tune one without finding it on the map
- [x] Check whether KHWD and KLAX Tower have moved. On Dec 22, 2026, LiveATC still listed [KHWD](https://www.liveatc.net/search/?icao=khwd) and [KLAX Tower #1](https://www.liveatc.net/search/?icao=klax) as down at their original mounts. KLAX North/South Tower #2 (`khhr1_klax_twr`) streamed in Chrome.
- [ ] Recheck KHWD, KLAX Tower #1 and the dedicated [KSFO Tower and Ground feeds](https://www.liveatc.net/search/?icao=ksfo) that LiveATC listed as down on Dec 22, 2026
- [ ] Automatically fall back to an alternate receiver covering the same frequencies when the configured feed is unavailable, starting with KLAX Tower #2
- [ ] Let me listen to all available frequencies at an airport, prioritizing Tower, then Ground and ATIS where available
- [ ] Add Bay Area receivers for KHAF, KCCR, KLVK, San Jose, Reid-Hillview and other nearby fields
- [ ] Save favorite airports and recently tuned frequencies

## Map

- [x] Search by airport identifier or name and jump to the field
- [ ] Add a ForeFlight-style **Aeronautical** layer and make it the default instead of Sectional
  - [ ] Draw airspace boundaries, floors and ceilings alongside airports, runways, navaids and fixes
  - [ ] Show more detail as you zoom in and keep aircraft data blocks legible over the chart
  - [ ] Offer four layers in this order — Aeronautical, Sectional, Satellite and Street
  - [ ] Keep the current view, traffic, weather and tuned feed when switching layers
- [x] Let me recenter on the tuned airport in one click
- [ ] Label both runway ends on Satellite and Street
- [ ] Add a legend for airport colors, receiver indicators and aircraft symbols
- [ ] Draw extended runway centerlines with configurable distance markers
- [ ] Add optional distance rings around the selected airport
- [ ] Measure distance and bearing between two points
- [ ] Remember the last map position, zoom and layer
- [ ] Share a URL that opens an airport, map view and selected feed
- [x] Switch between the FAA Sectional and Esri Satellite and Street maps
- [x] Draw airport markers, mark fields that have receivers and show runway centerlines on Satellite and Street

## Airport Information

- [ ] Audit published frequencies against authoritative records and review the frequency filter. The filter hides all ATIS entries at 79 airports in the bundled data, including KSFO and KJFK.
- [x] Keep the airport panel within the map and scroll long frequency lists. KCVG has 22 visible entries.
- [ ] Show field elevation, runway dimensions, surface and lighting
- [ ] Distinguish surveyed runway geometry from approximate centerlines
- [ ] Link to airport diagrams and published approach procedures
- [x] Click an airport to see its published frequencies and available LiveATC feeds

## Production and Costs

- [ ] Apply server-side usage limits to transcription and grounding requests
- [ ] Set AI Gateway spending thresholds and alerts and track transcription cost per listening hour
- [ ] Fall back to replay-only mode when the AI budget is exhausted or transcription is unavailable. Explain when AI Gateway is unconfigured.
- [ ] Validate the full request body and limit its size in `/api/ground`
- [ ] Validate uploaded audio format and duration before submitting it to the model
- [ ] Return clear errors to users without exposing raw model provider responses
- [ ] Verify permissions for redistributing, processing and retaining LiveATC audio before expanding public availability
- [ ] Explain that traffic and weather can be delayed and that AI transcripts and runway suggestions are for information only
- [ ] Document what traffic, weather and matching data go to external services and how long each service retains audio and data
- [ ] Review attribution and usage requirements for each data provider
- [x] Limit audio uploads to 2 MiB even when the request arrives in chunks
- [x] Explain in the README what LiveATC sees when I tune in and when audio clips leave the browser

## Performance and Reliability

- [ ] Distinguish unavailable services, empty results, rate limits and local configuration errors in the UI
- [ ] Offer recovery when WebGL is unavailable or the map fails to initialize
- [ ] Isolate audio meter updates and traffic interpolation so they don't rerender the whole cockpit
- [ ] Pause unnecessary weather polling in hidden tabs and refresh weather and traffic promptly when returning, respecting provider cooldowns
- [ ] Share loaded airport and runway data to avoid duplicate downloads and parsing
- [x] Refresh the audio meter at most 25 times per second while processing every sample

## Usability and Accessibility

- [ ] Make the transcript panel collapsible so there's room for the map on smaller screens
- [ ] Adapt the map, weather bar and panels to phones and tablets and keep tuner controls reachable on narrow screens
- [x] Support keyboard navigation for choosing airports and tuning feeds
- [ ] Increase the clickable area of small airport markers
- [ ] Improve secondary text contrast and give weather categories cues beyond color
- [ ] Add a shortcut to replay the latest transmission and shortcuts for common listening actions
- [ ] Add settings for display preferences, units, audio and transcription and remember them across sessions
- [ ] Add a short guide to the controls and data sources

## Learning and Training

- [ ] Let me hide the transcript, listen to a clip and reveal the text when I'm ready
- [ ] Add listening exercises that ask for the callsign, runway or instruction before revealing the transcript
- [ ] Pair controller instructions with pilot readbacks when the match is reliable
- [ ] Add a student pilot mode with ATC terms, expanded abbreviations and instruction explanations on demand
- [ ] Show phonetic callsign spellings and explain how to read aircraft data blocks
- [ ] Draw traffic pattern legs around an airport
- [ ] Offer a guided first session at a busy airport that shows how to tune in and follow an aircraft

## Monitoring and Debugging

Keep this barebones. Start with Vercel's existing logs and only add telemetry that answers a specific debugging question.

- [ ] Log failed upstream requests with the service, operation, elapsed time and HTTP status or underlying error code
  - [ ] For traffic and weather, flag timeouts and rate limits. For transcription and grounding, include the model that failed.
- [ ] For traffic, weather, transcription and matching, skip successful polls, warn once per outage and keep audio, transcripts and credentials out of logs
- [x] Warn in the browser console when audio setup or capture fails. On stream failure, log the mount, connection or read stage, HTTP status when available and whether the request timed out.
- [x] Skip normal stops and repeated stream failures during retries. Keep audio and credentials out of playback logs.

## Data and Analytics

- [ ] Check generated airport, runway and frequency data for missing, duplicate and suspicious records
- [ ] Add a refresh option to `npm run build:airspace` so I can update the cached CSVs without deleting them by hand
- [ ] Show when the static airport and runway data was last updated
- [ ] Track unique visitors and page views in production with Vercel Web Analytics
  - [x] Enable Web Analytics for Sector on the Hobby plan
  - [ ] Run `npm install @vercel/analytics`
  - [ ] In `app/layout.tsx`, import `{ Analytics }` from `@vercel/analytics/next` and render `<Analytics />` after `{children}` inside `<body>`
  - [ ] Deploy to production, visit [Sector](https://sector-sandy.vercel.app) and confirm the visit appears in the [Analytics dashboard](https://vercel.com/shashjars-projects/sector/analytics)
- [x] Generate the US airport, runway and frequency files from OurAirports

## Testing

- [ ] Add a production smoke test for live audio, weather freshness and traffic availability
- [x] Test parallel runways, direct crosswinds, gusts and missing runway geometry
- [ ] Add a browser test that switches layers, tunes a feed, replays a clip and retunes while transcription is in progress
- [x] Test contradictory callsigns and runway numbers through the grounding route, including incomplete quotes
- [x] Test ambiguous abbreviated callsigns and rejected callsigns that remain in corrected text
- [x] Test grounding failures after successful transcription
- [x] Test queue cancellation and switching to replay-only mode with transcription requests already in flight
- [x] Add regression tests for Ground vs. Tower labels
- [x] Test callsign matching across pans, zooms, expired positions, failed refreshes and rapid retuning
- [ ] Run tests, lint and a production build on every pull request
- [ ] Compare callsign and runway accuracy before and after grounding on a fixed set of labeled clips
- [ ] Test capture, reconnects and replay in Safari, Firefox and on iOS
- [ ] Check playback and capture after backgrounding and resuming in Chrome, Safari, Firefox and on iOS
- [ ] Check memory use, audio object URL cleanup and reconnects over multi-hour sessions
- [ ] Add visual regression tests for dense traffic and small screens
- [x] Reproduce the Dec 21 KSQL incident with the cached August METAR and verify that stale conditions and runway suggestions disappear
- [x] Test weather API caching, empty responses, upstream failures and recovery
- [x] Test incomplete METARs, missing visibility and absent cloud reports
- [x] Test stalled streams, blocked autoplay, reconnects and rapid retuning
- [x] Add regression tests for audio segmentation and WAV encoding
- [x] Verify live capture, reconnects and replay in Chrome and WebKit. Both kept a single KSFO stream open past the old five-minute proxy limit.
- [x] Switch between Sectional, Satellite and Street without interrupting audio. Chrome captured 45 KSFO clips in 10 minutes 39 seconds and replayed the newest clip.
- [x] Verify replay-only mode captures clips without sending transcription or matching requests
- [x] Check clip cleanup in WebKit with 65 clips. Keep the newest 60, release the oldest five and release the rest on retune.

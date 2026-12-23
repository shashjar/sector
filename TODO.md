# Ideas for Extensions/Improvements to Sector

This is a living list of features I've built and things I'd like to add or improve in Sector.

## Priorities across the product

Start here when choosing what to work on next. Within each section, open tasks run from highest to lowest priority. Completed work stays with its feature.

1. [Check abbreviated callsigns at more airports and replace GPT-4o Transcribe before retirement](#transcription-and-callsign-matching)
2. [Verify that production instances share traffic requests and rate limits](#aircraft-and-traffic)
3. [Practice taxi clearances and build a traffic picture](#learn-an-airport-and-build-a-traffic-picture)
4. [Rehearse two-way radio calls and check my readbacks](#listen-and-talk-on-the-radio)

## ATC Audio

- [x] Show when speech was last detected alongside the connection status
- [x] Detect persistent background noise that repeatedly triggers transcription and pause automatic uploads until speech detection recovers
- [x] Add volume and mute controls that leave transmission capture running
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
- [x] Let me pin the weather bar to the airport I'm listening to while I pan around
- [x] Identify the reporting station and its distance from the selected airport when they differ
- [x] Expand the weather bar to see the full report
  - [x] Show the raw METAR alongside decoded conditions and the observation time in UTC and local time
  - [x] Include temperature, dew point, altimeter setting and cloud layers
  - [x] Draw the wind direction relative to the runways
- [x] Show recent METARs and trends in visibility, ceiling and wind
- [x] Add TAF forecasts where available
- [x] Add an optional precipitation radar overlay with a timestamp
- [x] Fix stale weather in the weather bar. On Dec 21, 2026, KSQL showed a 134-day-old METAR as VFR and favored runway 30.
  - [x] Investigate cache revalidation and reject observations older than the three-hour lookback window
  - [x] Hide the flight category and runway recommendation when the METAR is stale
- [x] Distinguish incomplete METARs from clear conditions
  - [x] Flag missing visibility or ceiling data when deriving a flight category. A KHAF report with no visibility or published category was displayed as VFR.
  - [x] Show unknown sky conditions when cloud data is missing. Only show clear when the report indicates it.
- [x] Clear old flight category colors when a station stops reporting and flag failed refreshes even if we have a previous METAR
- [x] Color airports by flight category and show the nearest reporting station's METAR, observation age and wind-favored runway

## Transcription and Callsign Matching

- [x] [Compare three transcription models and two matchers](scripts/speech/comparison.md) on noisy synthetic calls and real radio, including runway sides, hold-short instructions, false clearances, cost and latency
- [x] Require explicit words supporting clearance labels. A pilot reporting ready for takeoff and a taxi fragment received false takeoff labels in the radio benchmark. Test requests, cancellations, readbacks and actual clearances separately.
- [x] [Evaluate Haiku 5.5 on more radio calls labeled before model review and investigate slow responses](scripts/speech/follow-up.md)
- [ ] Get independent human review of the [listening notes](scripts/speech/radio.ts) and test abbreviated callsigns beyond KAGC. Track wrong links separately from correct links withheld for low confidence.
- [x] Keep replay available and skip matching on empty recognition without counting silence as a service outage
- [ ] Test and deploy a successor before [GPT-4o Transcribe retires on February 26, 2027](https://developers.openai.com/api/docs/deprecations). Include parallel runways and clipped callsigns.
- [ ] If Vercel AI Gateway credits run out, evaluate using OpenAI directly for transcription and Anthropic directly for callsign matching and instruction extraction.
  - The $200/month personal plans for [ChatGPT Pro](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) and [Claude Ultra](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans) each offer eligible subscribers $200 in monthly API credits. Claim each benefit separately and confirm the linked API organization's balance and model coverage before switching.
- [x] Track aircraft within 15 NM of the tuned airport when I pan away or zoom out too far for map traffic
- [x] Drop matching candidates when their positions expire on the map at 30 seconds, including during failed refreshes
- [x] Clear the previous airport's context on retune and snapshot the originating field and eligible aircraft for each clip
- [x] Reject nearby callsigns that contradict the quoted identifier and preserve the original wording
- [x] Keep rejected callsigns out of the corrected text as well as the callsign badge
- [x] Preserve the raw transcript if matching fails, including network errors and unreadable responses
- [x] Check runway assignments against the field's runways before displaying them
  - [x] Require the spoken number and side to agree with the proposed runway and keep the original wording on failure
- [x] Check extracted headings, squawk codes, frequencies and other instruction values before displaying them
- [x] Flag ambiguous matches when several nearby aircraft share the same abbreviated callsign
- [x] Show uncertain matches prominently and keep the original wording visible for low-confidence corrections
- [x] Explain why a match failed without guessing whether the aircraft has ADS-B Out
- [x] Show Ground for KSFO Ground transmissions instead of labeling every controller Tower. Use Controller for mixed feeds.
- [x] Match both flight IDs and registrations when they differ
- [x] Use recent exchanges on the same feed to resolve abbreviated callsigns
- [x] Expand airline telephony names and aircraft manufacturer names used for matching
- [x] Transcribe each clip through AI Gateway and allow switching to replay only
- [x] Use nearby aircraft, runways and frequencies to correct transcripts and extract instructions
- [x] Reject callsigns outside the candidate list and show those transmissions as Unmatched

## Aircraft and Traffic

- [x] Select an aircraft on the map to see its callsign, registration, type, altitude, groundspeed, track, vertical speed, squawk and last position update
- [x] Show the selected aircraft's recent controller and pilot exchanges in chronological order with replay for each clip
- [x] Use a dot when an aircraft's track is unknown so it doesn't appear to be flying north
- [x] Share the traffic cache and rate limit across server instances with [an optional Redis store](docs/traffic-cache.md)
- [ ] Configure the [shared traffic store](docs/traffic-cache.md) in production if needed. Verify that separate instances share cached traffic and rate limits using Redis metrics. A CDN hit alone can't confirm this.
- [x] Draw recent aircraft positions as fading trails
- [x] Follow a selected aircraft as it moves
- [x] Filter by altitude, aircraft type, airborne or ground status, and distance from an airport
- [x] Allow hiding aircraft data blocks and improve label placement in congested airspace
- [x] Show live ADS-B traffic with callsign, altitude, climb/descent and groundspeed
- [x] Estimate positions between updates and fade out stale contacts
- [x] Slow down traffic polling, share identical requests and back off when the provider rate limits us

## Transcript and Replay

- [x] Click a matched callsign in the transcript to highlight the aircraft on the map
- [x] Lower live audio during replay, keep capturing new transmissions and restore the previous volume when replay ends
- [x] Abort in-flight transcription and matching requests on retune, clip removal, unmount or switching to replay-only mode
- [x] Bound the processing queue and show when transcription is falling behind live audio
  - [x] Process two clips at a time and keep up to eight waiting. Leave older overflow clips available for replay.
- [x] Keep following new transmissions once the list reaches 60 unless I've scrolled up
- [x] Retry failed clips and allow manual transcription of clips captured in replay-only mode
- [x] Filter the transcript to one callsign and search by callsign, runway or instruction
- [x] Let me compare the original transcript with the corrected version side by side
- [x] Offer replay at 0.5×, 0.75×, 1× and 1.25× speed
- [x] Add previous and next clip controls, a playback progress bar and seeking within a clip
- [x] Bookmark transmissions for the current session
- [x] Let users flag incorrect callsigns and transcript errors
- [x] Drop queued clips and ignore late results after a retune or when a clip falls off the list

## Receiver Directory and Coverage

- [x] Add Boston Logan (KBOS) including combined and separate towers, Ground, ATIS, clearance, approach, departure, gates and flight service
- [x] Add three GA fields near Billerica, MA · Hanscom (KBED), Lawrence (KLWM) and Nashua (KASH)
- [x] Search receiver channels by MHz or airport and position and tune a matching receiver from the published frequency table

- [x] List available receivers and let me tune one without finding it on the map
- [x] Check whether KHWD and KLAX Tower have moved. On Dec 22, 2026, LiveATC still listed [KHWD](https://www.liveatc.net/search/?icao=khwd) and [KLAX Tower #1](https://www.liveatc.net/search/?icao=klax) as down at their original mounts. KLAX North/South Tower #2 (`khhr1_klax_twr`) streamed in Chrome.
- [x] Recheck KHWD, KLAX Tower #1 and the dedicated [KSFO Tower and Ground feeds](https://www.liveatc.net/search/?icao=ksfo). On Dec 22, 2026, KSFO Ground was back up. KHWD, KLAX Tower #1 and KSFO Tower were listed down. Prefer KLAX Tower #2 and the KSFO tower/ground scanner.
- [x] Automatically fall back to an alternate receiver covering the same frequencies when the configured feed is unavailable, starting with KLAX Tower #2
- [x] Let me listen to all available frequencies at an airport, prioritizing Tower, then Ground and ATIS where available
  - Sector offers the reviewed airport and terminal receivers, one at a time. Frequencies with no matching receiver remain reference-only. Area center and unrelated regional channels remain in LiveATC’s full directory.
- [x] Add Bay Area receivers for KHAF, KCCR, KLVK, San Jose, Reid-Hillview and other nearby fields
- [x] Save favorite airports and recently tuned frequencies

## Map

- [x] Search by airport identifier or name and jump to the field
- [x] Add a ForeFlight-style **Aeronautical** layer and make it the default instead of Sectional
  - [x] Draw airspace boundaries, floors and ceilings alongside airports, runways, navaids and fixes
  - [x] Show more detail as you zoom in and keep aircraft data blocks legible over the chart
  - [x] Offer four layers in this order — Aeronautical, Sectional, Satellite and Street
  - [x] Keep the current view, traffic, weather and tuned feed when switching layers
- [x] Let me recenter on the tuned airport in one click
- [x] Label both runway ends on Satellite and Street
- [x] Add a legend for airport colors, receiver indicators and aircraft symbols
- [x] Draw extended runway centerlines with configurable distance markers
- [x] Add optional distance rings around the selected airport
- [x] Measure distance and bearing between two points
- [x] Remember the last map position, zoom and layer
- [x] Share a URL that opens an airport, map view and selected feed
- [x] Switch between the FAA Sectional and Esri Satellite and Street maps
- [x] Draw airport markers, mark fields that have receivers and show runway centerlines on Satellite and Street

## Airport Information

- [x] Audit published frequencies against authoritative records and review the frequency filter. The filter hides all ATIS entries at 79 airports in the bundled data, including KSFO and KJFK.
- [x] Keep the airport panel within the map and scroll long frequency lists. KCVG has 22 visible entries.
- [x] Show field elevation, runway dimensions, surface and lighting
- [x] Distinguish surveyed runway geometry from approximate centerlines
- [x] Link to airport diagrams and published approach procedures
- [x] Click an airport to see its published frequencies and available LiveATC feeds

## Production

- [x] Fall back to replay-only mode when transcription is unavailable. Explain when AI Gateway is unconfigured.
- [x] Validate the full request body and limit its size in `/api/ground`
- [x] Validate uploaded audio format and duration before submitting it to the model
- [x] Return clear errors to users without exposing raw model provider responses
- [x] Explain that traffic and weather can be delayed and that AI transcripts and runway suggestions are for information only
- [x] Document what traffic, weather and matching data go to external services and how long each service retains audio and data
- [x] Review attribution and usage requirements for each data provider
- [x] Limit audio uploads to 2 MiB even when the request arrives in chunks
- [x] Explain in the README what LiveATC sees when I tune in and when audio clips leave the browser

## Performance and Reliability

- [x] Distinguish unavailable services, empty results, rate limits and local configuration errors in the UI
- [x] Offer recovery when WebGL is unavailable or the map fails to initialize
- [x] Isolate audio meter updates and traffic interpolation so they don't rerender the whole cockpit
- [x] Pause unnecessary weather polling in hidden tabs and refresh weather and traffic promptly when returning, respecting provider cooldowns
- [x] Share loaded airport and runway data to avoid duplicate downloads and parsing
- [x] Refresh the audio meter at most 25 times per second while processing every sample

## Usability and Accessibility

- [x] Make the transcript panel collapsible so there's room for the map on smaller screens
- [x] Adapt the map, weather bar and panels to phones and tablets and keep tuner controls reachable on narrow screens
- [x] Support keyboard navigation for choosing airports and tuning feeds
- [x] Increase the clickable area of small airport markers
- [x] Improve secondary text contrast and give weather categories cues beyond color
- [x] Add a shortcut to replay the latest transmission and shortcuts for common listening actions
- [x] Add settings for display preferences, units, audio and transcription and remember them across sessions
- [x] Add a short guide to the controls and data sources

## Learning and Training

Start with one lesson I can rehearse at home, fly with my instructor and revisit afterward. Build the first version around a student pilot flying a single-engine airplane at KSQL. Let me change the airplane, airport and lesson as I progress.

### First complete lesson at San Carlos

- [x] Let me pick KSQL on the map and start a pattern lesson with my airplane, callsign, starting ramp and instructor's goals
- [x] Walk me through a briefing, preflight, start, taxi, run-up, departure, one circuit, landing, taxi back and shutdown
- [x] Pause before each decision and let me point to the next control, say the call or draw the next leg before showing a hint
- [x] On the second circuit, put traffic on the runway and let me rehearse a go-around, the radio call and how I'd rejoin the pattern
- [x] Let me replay just the part I struggled with, try it without prompts and save one question for my instructor
- [x] Make the entire lesson work with scripted traffic and radio calls when no receiver, weather report or transcription service is available

### Prepare for my next lesson

- [x] Turn my instructor's notes or a syllabus entry into a lesson plan with prerequisites, reading, maneuvers, common mistakes and completion standards
- [x] Build a one-page kneeboard sheet with my goals, airport diagram, frequencies, practice area, checkpoints, expected calls and open questions
- [x] Save a profile for each airplane I fly with its panel photo, installed equipment, fuel system, limitations, reference speeds and checklist revision
- [x] Link airplane-specific steps and numbers to the applicable flight manual, supplements or school checklist. Flag missing or conflicting values for instructor review.
- [x] Quiz me on pilot readiness, aircraft documents, inspections and equipment discrepancies using the airplane and flight I've planned
- [x] Compare my personal minimums and instructor limits with the scenario. Ask what would make me delay, change the lesson or stay on the ground.
- [x] Save the briefing I practiced with and highlight changes in weather, runway closures, notices and restrictions before the lesson

### Chair-fly the cockpit and maneuvers

- [x] Let me mark controls and instruments on a cockpit photo, then practice locating them from the pilot's seat with labels hidden
- [x] Rehearse a walkaround with photos and planted discrepancies. Ask what I'd inspect, why it matters and where I'd check an unfamiliar finding.
- [x] Practice flows from memory, verify them against my checklist and resume after an interruption without losing my place
- [x] Let me tune and swap radios, adjust the audio panel, set the transponder and load or amend a GPS route on a practice panel
- [x] Build maneuver cards for climbs, descents, steep turns, slow flight, stalls, ground reference maneuvers and basic instrument flight
  - [x] Have me brief the objective, clearing checks, entry, outside references, instrument scan, recovery and common errors
  - [x] Pause mid-maneuver and ask what I should see, what changed and how I'd recognize and correct a developing error
- [ ] Add maneuver cards for normal, crosswind, short-field and soft-field takeoffs and landings. Let me compare sight pictures, energy management and reasons to discontinue an approach.
- [x] Support guided practice, unprompted rehearsal and a five-minute drill starting at any phase of flight

### Learn an airport and build a traffic picture

- [ ] Trace a simulated taxi clearance from parking on an airport diagram, mark hold-short points and runway crossings, then compare my route with the clearance
- [ ] Change my taxi route on the diagram after amended instructions or a missed turn. Include unfamiliar signs, markings and hot spots, and let me follow progressive taxi instructions.
- [ ] Extend the KSQL runway 30 drawing exercise to other runways and airports. Let me rehearse left and right traffic, entries, departures, sequencing and runway changes.
- [ ] Show a pilot's-eye view of landmarks, runway geometry and nearby terrain. Ask me to identify the airport, runway and traffic before revealing labels.
- [ ] Freeze a traffic scenario, hide the targets and have me place other aircraft using the calls I heard. Reveal their positions and replay the sequence.
- [ ] Rehearse arrivals and departures at both towered and non-towered fields, including an unfamiliar airport at night

### Listen and talk on the radio

- [x] Let me hide the transcript, listen to a clip and reveal the text when I'm ready
- [x] Add listening exercises that ask for the callsign, runway or instruction before revealing the transcript
- [x] Pair controller instructions with pilot readbacks when the match is reliable
- [x] Pause after a controller call, let me record my own readback and play it alongside the actual reply. Flag uncertain transcripts before using them for feedback.
- [ ] Give me a simulated push-to-talk radio with other traffic, frequency changes and a controller that responds to what I actually say
- [ ] Practice copying a full ATIS and using it on first contact. Rehearse flight following, handoffs, position reports and CTAF calls.
- [ ] Mix in similar callsigns, blocked transmissions and amended instructions. Let me ask for clarification, say unable or request more time.
- [ ] Check my own readback against the simulated clearance. Compare callsign, runway, hold-short instructions, heading, altitude, frequency and squawk. Accept equivalent phrasing and explain consequential omissions.
- [x] Add a student pilot mode with ATC terms, expanded abbreviations and instruction explanations on demand
- [x] Show phonetic callsign spellings and explain how to read aircraft data blocks
- [x] Offer a guided first session at a busy airport that shows how to tune in and follow an aircraft

### Plan and rehearse a cross-country

- [x] Draw a route on the sectional and have me explain my checkpoints, altitudes, terrain clearance, airspace transitions, communication plan and diversion options
- [x] Build a weather briefing exercise using METARs, TAFs, winds aloft, pilot reports and advisories. Ask how conditions might change by each checkpoint and the return flight.
- [x] Have me find relevant NOTAMs and temporary flight restrictions, explain their effect and revise the plan
- [ ] Let me work out weight and balance, density altitude, takeoff and landing performance, and climb before revealing the steps and sources. Extend the navigation log's cruise fuel calculation to include start, taxi, climb, descent and reserves.
- [ ] Change a passenger, baggage, fuel load, temperature or runway and show which margins changed. Flag inputs outside the published performance data.
- [x] Build a navigation log by hand, then check wind correction, heading, groundspeed, time and fuel for each leg
- [ ] Fly the route on the map with the ownship symbol hidden. Use landmarks, time and heading to estimate position, then compare with the simulated track.
- [ ] Introduce a stronger headwind, a lowering ceiling, a closed destination or a lost checkpoint. Have me choose when to turn back, divert or land and update the plan.

### Practice judgment and emergencies

- [x] Let my instructor or me create branching scenarios with a hidden event, a decision point and several defensible outcomes
- [ ] Rehearse a rejected takeoff, engine trouble at different phases of flight, electrical faults, radio failure, deteriorating visibility and a passenger emergency
- [ ] Pause at the first symptom and ask what I noticed, what needs attention first, what can wait and which checklist applies
- [x] Add distractions, fatigue, a rushed departure or pressure to get home. Replay the same decision with one condition changed and compare my reasoning.
- [ ] Let me brief a passenger, coordinate with another pilot, explain a change of plan and practice asking ATC for help

### Debrief, prepare for a checkride and stay proficient

- [x] Save a session timeline with my route, decisions, calls, missed checks and hints. Jump from each debrief note to the moment it happened.
- [x] After a real lesson, import my own flight track, compare it with the plan and add instructor feedback at specific points. Mark gaps where the track cannot explain what happened.
- [x] Keep a practice journal of what went well, what surprised me and what to repeat. Carry unresolved items into the next lesson brief.
- [ ] Extend the lesson planner's [FAA Airman Certification Standards](https://www.faa.gov/training_testing/testing/acs) references to practice exercises. Track knowledge, risk management and skills separately. Leave in-air performance assessments to my instructor.
- [ ] Run a mock oral around a flight I planned. Ask follow-up questions, let me look up an answer and link feedback to the relevant source and edition.
- [ ] Build short review sessions from recurring mistakes, topics I haven't practiced lately and upcoming solo, cross-country, checkride or flight review goals
- [ ] Add recurrent practice for returning after a break, switching airplanes or avionics, carrying passengers and visiting unfamiliar or challenging airports
- [ ] Add instrument scenarios for copying a clearance, briefing a departure or approach, holding, changing an approach and flying a missed approach

### Keep practice separate from live operations

- [x] Clearly label simulated traffic, weather, calls and clearances throughout a session. Keep practice audio separate from live receivers and microphone recordings local by default.
- [x] Show the source, effective date and age of charts and reports. Distinguish saved scenarios from current conditions and link to official briefing sources.
- [ ] Fill gaps in practice explanations with references to the [Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook), [Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and applicable aircraft documents. Let me flag a specific explanation for instructor review with its source attached.
- [x] Keep practice history separate from logged flight time, endorsements, currency and instructor sign-offs

## Monitoring and Debugging

Keep this barebones. Start with Vercel's existing logs and only add telemetry that answers a specific debugging question.

- [x] Log failed upstream requests with the service, operation, elapsed time and HTTP status or underlying error code
  - [x] For traffic and weather, flag timeouts and rate limits. For transcription and grounding, include the model that failed.
- [x] For traffic, weather, transcription and matching, skip successful polls, warn once per outage and keep audio, transcripts and credentials out of logs
- [x] Warn in the browser console when audio setup or capture fails. On stream failure, log the mount, connection or read stage, HTTP status when available and whether the request timed out.
- [x] Skip normal stops and repeated stream failures during retries. Keep audio and credentials out of playback logs.

## Data and Analytics

- [x] Check generated airport, runway and frequency data for missing, duplicate and suspicious records
- [x] Add a refresh option to `npm run build:airspace` so I can update the cached CSVs without deleting them by hand
- [x] Show when the static airport and runway data was last updated
- [x] Track unique visitors and page views in production with Vercel Web Analytics
  - [x] Enable Web Analytics for Sector on the Hobby plan
  - [x] Run `npm install @vercel/analytics`
  - [x] Render `@vercel/analytics/next` after `{children}` inside `<body>` in `app/layout.tsx` through a production-only client wrapper that strips shared URL parameters
  - [x] Deploy to production, visit [Sector](https://sector-sandy.vercel.app) and confirm the visit appears in the [Analytics dashboard](https://vercel.com/shashjars-projects/sector/analytics)
- [x] Generate the US airport, runway and frequency files from OurAirports

## Testing

- [x] Add a production smoke test for live audio, weather freshness and traffic availability
- [x] Test parallel runways, direct crosswinds, gusts and missing runway geometry
- [x] Add a browser test that switches layers, tunes a feed, replays a clip and retunes while transcription is in progress
- [x] Test contradictory callsigns and runway numbers through the grounding route, including incomplete quotes
- [x] Test ambiguous abbreviated callsigns and rejected callsigns that remain in corrected text
- [x] Test grounding failures after successful transcription
- [x] Test queue cancellation and switching to replay-only mode with transcription requests already in flight
- [x] Add regression tests for Ground vs. Tower labels
- [x] Test callsign matching across pans, zooms, expired positions, failed refreshes and rapid retuning
- [x] Run tests, lint and a production build on every pull request
- [x] Compare callsign and runway accuracy before and after grounding on a fixed set of labeled clips
- [x] Verify synthetic MP3 capture before and after a dropped connection and replay in Chrome, Firefox and Playwright WebKit locally and in production
- [x] Verify capture, reconnects and replay in macOS Safari with a local, muted MP3 fixture
- [x] In desktop Chrome and macOS Safari, verify a real tab visibility change, full 2.18-second replay before and after it, and fresh synthetic clips on return
- [x] Check memory use, audio object URL cleanup and reconnects over multi-hour sessions
  - Chrome, Dec 22, 2026 · 130 minutes on a production build with synthetic streams. 23 connections, 1,655 audio URLs created and all revoked after the final retune. At most 60 clips retained. Sampled JS heap after garbage collection went from 25 to 27 MiB. See [repeat instructions](README.md#extended-audio-test).
- [x] Add visual regression tests for dense traffic and small screens
- [x] Reproduce the Dec 21 KSQL incident with the cached August METAR and verify that stale conditions and runway suggestions disappear
- [x] Test weather API caching, empty responses, upstream failures and recovery
- [x] Test incomplete METARs, missing visibility and absent cloud reports
- [x] Test stalled streams, blocked autoplay, reconnects and rapid retuning
- [x] Add regression tests for audio segmentation and WAV encoding
- [x] Verify live capture, reconnects and replay in Chrome and WebKit. Both kept a single KSFO stream open past the old five-minute proxy limit.
- [x] Switch between Sectional, Satellite and Street without interrupting audio. Chrome captured 45 KSFO clips in 10 minutes 39 seconds and replayed the newest clip.
- [x] Verify replay-only mode captures clips without sending transcription or matching requests
- [x] Check clip cleanup in WebKit with 65 clips. Keep the newest 60, release the oldest five and release the rest on retune.

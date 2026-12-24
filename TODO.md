# Sector product backlog

Keep ideas here until they have a scope and a way to verify the result. Track assignments and review in the [work queue](docs/agents/workflow.md). Check off a product outcome once all its parts are verified and complete. [Delivery history](docs/completed.md) records completed assignments, the earlier checklist and incident notes.

## Priorities across the product

1. [Check abbreviated callsigns at more airports and replace GPT-4o Transcribe before retirement](#transcription-and-callsign-matching)
2. [Verify that production instances share traffic requests and rate limits](#aircraft-and-traffic)
3. [Practice taxi clearances and build a traffic picture](#learn-an-airport-and-build-a-traffic-picture)
4. [Rehearse two-way radio calls and check my readbacks](#listen-and-talk-on-the-radio)

The [chair-flight plan](docs/product/chair-flight.md) connects priorities 3 and 4 to a full lesson. [Find a proposal by milestone](docs/product/flight-queue.md). Use the queue for approved steps. New proposals still require owner approval.

## Inbox

Capture discoveries while working. Search existing outcomes, briefs and issues first. Link related work, describe the user's problem and suggest one small investigation. Leave private flight details and recordings out. Move scoped entries to the initiative map with their SEC ID.

- [ ] **Keep cockpit checks working when Three.js changes.** Playwright loads the CommonJS build during discovery even though [the reach test](tests/flight-reach.spec.ts) uses ES imports. Three.js r188 warns that this entry point will be removed. Before upgrading, try native ES module loading for the reach and [stack](tests/flight-stack.spec.ts) checks with their camera helpers. Compare discovery with both preview flags on and off, then verify the same projected control positions. Related to [SEC-019](docs/experiments/browser-coverage.md).
- [ ] **Look around the cockpit with a headset.** A seated pilot wants to lean past the yoke, scan outside and operate radios with a handheld controller. [Explore an optional headset path](docs/product/cockpit.md#optional-headsets) starting with Meta Quest 3S, older devices and other or future models. Keep the full browser lesson accessible on desktop and phone. Owner suggestion · [SEC-111](https://github.com/shashjar/sector/issues/114) · Proposed research.
- [x] **Respect a deleted or replaced panel.** A [transaction check](docs/experiments/practice-storage.md#conflicting-panel-edits) now guards saves, removal and Remove all. Keep stale edits available under a different name.
- [ ] **Protect practice edits in two tabs.** Verify [competing writes](docs/experiments/practice-storage.md#reproductions-and-fixes-to-test) for saved timelines, plans, flows and scenarios. A browser lock can still leave a second tab with stale data. Test replacements, denied storage and interruption before changing a storage format.
- [x] **Show saved plans without notes.** [Recover all seven fields](tests/plan.spec.ts), preserve the earlier version and mark the missing source on screen and paper. Opening another version clears highlights.
- [x] **Keep a KSQL response in view.** [Repeat the mobile checks](docs/experiments/mobile-practice.md#after-the-practice-changes) at 200% text. Type through timer expiry, sketch by direction, compare, retry and reopen a note without losing either exit.
- [x] **Make each cockpit marker reachable.** [Panel follow-up](docs/experiments/mobile-practice.md#after-the-panel-changes) covers Fit, Zoom and Practice at 200% text.
- [x] **Start debrief at the track.** [Debrief follow-up](docs/experiments/mobile-practice.md#after-the-debrief-changes) covers opening, selecting points, editing feedback and retrying a plan on phones.
- [ ] **Keep the motion and controls together.** The [software graphics measurements](docs/experiments/flight-performance.md) missed the 100 ms response target even after detail reduction. Repeat on a modest physical phone and laptop for 30 continuous minutes. Include fast turns, repeated quick control changes, resizing and graphics loss. Count pauses and compare actual control-to-display delay with the 250 ms interruption guard before relying on continuous movement.
- [x] **Exercise flight adapters on changes.** [SEC-019](docs/experiments/browser-coverage.md) found missed workflows for the room, private mount and several map changes. [Focused selection](docs/testing.md#flight-preview) includes the route guard, affected adapters and representative shared consumers. Verify both build profiles.
- [x] **Distinguish disagreement in a likely replay pair.** [Compare the opposite turn words](docs/experiments/readback-cases.md#compare-the-original-turn-words) after revealing a likely pair. Both original clips remain available. Ambiguous turns stay unmarked.
- [ ] **Reproduce map timeouts under load.** In SEC-009 verification, map-link, map-pick, map-recovery and map hit five-second waits with concurrent builds and browsers. All four passed twice on the same build with one worker. The 24 December baseline also timed out at Pick a target in First listen and the initial KSQL weather label in Map. [Weather lookup](components/scope/useWeather.ts) now starts before tiling finishes. The guide test now requires a single successful click. The [offline checks](docs/testing.md#offline-map-checks) now cover delayed directory success and failure with held tiles. Under load the Follow selection could still time out at 300 ms with the panel open. Follow and Map pick now wait for a selectable marker before clicking once. Both passed twice with synthetic overlays, as did the receiver handoff. Recheck the whole map suite under load with the separate full chart cases.
- [x] **Keep selected traffic in sight on small phones.** [Synthetic map checks](tests/follow.spec.ts) cover selection and Follow with the position explanation open or closed. The sheet leaves the selection ring clear at 320 × 600 and on a short phone without a camera jump ([SEC-023](https://github.com/shashjar/sector/issues/24)).
- [ ] **Radio practice on real phones.** Students using a screen reader may hear prompts and device speech together. Browser checks for [ATIS](tests/atis.spec.ts) and [traffic recall](tests/traffic-recall.spec.ts) leave this interaction unverified. Try one by-ear round with VoiceOver or TalkBack, interrupt playback, return and switch to text. Record any lost focus or overlapping speech. Related to SEC-015.
- [ ] **Catch stale project columns.** An agent looking for work can see Inbox even after an issue gets its Proposed label. This happened on import of SEC-021–030. Investigate a read-only comparison of project Status and issue labels with existing project access. Report missing cards and mismatches without publishing private board content.
- [ ] **Rehearse a familiar field.** For one real airport, investigate geometry, chart currency, rights and review needs before extending SEC-034. Verify [current equipment and serviceability](docs/product/flight/n458sp-sources.md) separately under SEC-101.

## Initiative map

| Product outcome | First assignments | Follow-up |
| --- | --- | --- |
| Reliable interpretation | SEC-001–004, 018 | Independent labels, approved comparisons and a reversible model migration |
| Shared traffic | SEC-005–006 | Authorized verification across deployed instances |
| Current data | SEC-007 | Paired releases and changeover checks |
| Airport practice | SEC-008–011 | Review the fictional exercise with an instructor before release |
| Two-way radio | SEC-012–013 | Simulated exchanges, uncertainty and meaningful feedback |
| Lesson continuity | SEC-014–017 | Maneuvers, navigation, stored work and smaller screens |
| Regression prevention | SEC-019–020 | Browser coverage and audio failure cases |
| Listening and map tools | [SEC-021](https://github.com/shashjar/sector/issues/22), [SEC-022](https://github.com/shashjar/sector/issues/23), [SEC-023](https://github.com/shashjar/sector/issues/24) | [All three complete](docs/completed.md). Check selected targets on small phones before Follow |
| Flight practice proposals | [SEC-024](https://github.com/shashjar/sector/issues/25), [SEC-025](https://github.com/shashjar/sector/issues/26), [SEC-026](https://github.com/shashjar/sector/issues/27) | Compare patterns, account for fuel and brief a passenger |
| Review proposals | [SEC-027](https://github.com/shashjar/sector/issues/28), [SEC-028](https://github.com/shashjar/sector/issues/29), [SEC-029](https://github.com/shashjar/sector/issues/30), [SEC-030](https://github.com/shashjar/sector/issues/31) | Connect questions to lessons, revisit missed checks, compare debrief moments and try an oral question |
| [Cockpit and anticipation](docs/product/cockpit.md) | SEC-101–110 | Verify references, operate the seated panel, prepare before workload rises and fly out for landing practice |
| [Continuous flight](docs/product/chair-flight.md) | SEC-031–071 | First Ground exchange, moving taxi, departure, local lesson, pattern, landing and parking |
| [Learning and release](docs/product/flight-verification.md) | SEC-072–087 | Review, retry, optional voice, accessibility, independent checks and release decision |
| [Other flights and ways to practice](docs/product/flight-queue.md#extend-the-kinds-of-flight) | SEC-088–100 | Changing plans, longer routes, new services, lesson assembly, hardware and observer mode |

The [roadmap](ROADMAP.md) groups later exercises by milestone. Start with one lesson a student can rehearse at home, fly with an instructor and revisit afterward. Keep monitoring focused on specific debugging questions.

## Transcription and Callsign Matching

- [ ] Use the [blinded listening forms](docs/experiments/listening-review.md) for independent human review of the [provisional notes](scripts/speech/radio.ts). Test abbreviated callsigns beyond KAGC. Track wrong links separately from [withheld proposals](docs/experiments/link-loss.md). The three historical losses need the original matching records to establish which aircraft were proposed.
- [ ] Prepare replay-only fallback by February 12. Use the [paired comparison and rejection rules](docs/experiments/speech-migration.md) before [GPT-4o Transcribe retires on February 26, 2027](https://developers.openai.com/api/docs/deprecations). Require approval for licensed inputs, spend and any release.
- [ ] Measure time to first text and final matching separately with the [offline backlog exercise](docs/experiments/latency.md). Count hidden, skipped and cancelled results.
- [ ] If Vercel AI Gateway credits run out, evaluate using OpenAI directly for transcription and Anthropic directly for callsign matching and instruction extraction.
  - The $200/month personal plans for [ChatGPT Pro](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) and [Claude Ultra](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans) each offer eligible subscribers $200 in monthly API credits. Claim each benefit separately and confirm the linked API organization's balance and model coverage before switching.

## Aircraft and Traffic

The [local Redis tests](docs/experiments/redis-local.md) passed. Use the [bounded verification plan](docs/traffic-verification.md) only with separate operator approval for production.

- [ ] Configure the [shared traffic store](docs/traffic-cache.md) in production if needed. Verify that separate instances share cached traffic and rate limits using Redis metrics. Check the [traffic response timestamps](docs/experiments/traffic-positions.md) on cache hits and misses, including a retained Date without Age. A CDN hit alone can't confirm this.
- [ ] Decide whether a still map should refresh every 5 seconds instead of 10. Listeners would see positions about 2.5 seconds newer on average, for [twice the provider calls](docs/experiments/traffic-sharing.md). Confirm the production adsb.lol key’s daily allowance first.

## Learning and Training

### Chair-fly a whole lesson

Each outcome should work as a short rehearsal and as part of a continuous flight. The [work index](docs/product/flight-queue.md) links all 80 briefs and issues. The existing exercises remain independent.

- [x] [Call Ground from West ramp](https://github.com/shashjar/sector/issues/47), repair a missed hold and compare attempts in the local parked preview.
- [x] Recheck the stop after an amendment, interrupted transmission or missed call on the wrong radio ([SEC-067](https://github.com/shashjar/sector/issues/51)).
- [x] Carry a preflight decision into a cold study, interrupt cranking, then [taxi a running example to a measured hold](tests/flight-fixture/README.md#taxi-to-the-hold). Rebrief a change on the diagram and try the crossing decision again ([SEC-068](https://github.com/shashjar/sector/issues/71)).
- [ ] Resolve the [pre-start evidence gap](docs/product/flight/evidence.md) before rehearsing a full start. Carry the same energy, fuel and controls through the transition. Check sight lines and traffic before joining a complete flight.
- [x] [Work Tower, depart or reject](tests/flight-fixture/README.md#fly-beyond-the-hold), navigate by outside references and fly a lesson while still managing the airplane and radio ([SEC-069](https://github.com/shashjar/sector/issues/72)).
- [x] [Call inbound from the quarry](tests/flight-fixture/README.md#return-to-alder-bend), fly a revised pattern entry, sequence behind traffic and decide whether to land or go around ([SEC-070](https://github.com/shashjar/sector/issues/73)).
- [x] [Choose an exit before touchdown](tests/flight-fixture/README.md#continue-through-shutdown). Carry speed, traffic and fuel through assisted rollout. Call Ground, repair the taxi route, park and secure the same airplane ([SEC-071](https://github.com/shashjar/sector/issues/74)).
- [x] [Return to West ramp after the taxi readback](tests/flight-fixture/README.md#work-a-busy-channel). Compare what I really heard when I stayed on frequency or tuned away ([SEC-072](https://github.com/shashjar/sector/issues/75), [SEC-073](https://github.com/shashjar/sector/issues/76)).
- [x] [Compare an interrupted radio exchange against a typed flight](lib/practice/flight/voiceSession/README.md). Verify that a private reply never counts as a call ([SEC-080](https://github.com/shashjar/sector/issues/82)). Silent test devices only.
- [x] [Compare what I heard, what I intended and what I did](lib/practice/flight/learning/README.md) across a full flight. Retry a moment with accessible controls and bring a question to my instructor ([SEC-082](https://github.com/shashjar/sector/issues/83)).
- [x] [Challenge a clearance with a different radio history](docs/experiments/flight-safety.md) on the same track. Check the whole flight through shutdown and reject invented receipts ([SEC-083](https://github.com/shashjar/sector/issues/84)).
- [x] [Compare two holds and a moving stop from the student seat](docs/product/flight/instructor-review.md) and repeat the key decisions after the Ground and rendering changes ([SEC-084](https://github.com/shashjar/sector/issues/85)).
- [ ] Obtain [qualified review of each open finding](docs/product/flight/instructor-review.md#open-findings-for-this-edition) on a named build before considering wider access.
- [x] [Check the transmitter, pause and brake at 320 px](docs/experiments/flight-access.md). Keep the recent receipt distinct from landing authority on a go-around ([SEC-085](https://github.com/shashjar/sector/issues/86)).
- [x] [Compare one flight under two rendering loads](docs/experiments/flight-performance.md). Recheck the sign, tuned frequencies, pause and retry cleanup. Keep a stable manual pace available ([SEC-086](https://github.com/shashjar/sector/issues/87)).
- [ ] Repeat the [device checks](docs/experiments/flight-access.md#manual-retest-before-expanding-access) with a physical keyboard, real phone input, a screen reader and a switch before widening access.
- [x] [Rehearse a load change before starting](lib/practice/flight/loading/README.md). Compare the unrounded moment and observed burn against a fictional paper plan. Keep effects separate from the aircraft pending approved data ([SEC-090](https://github.com/shashjar/sector/issues/93)).
- [x] [Reconsider the climb](tests/flight-fixture/README.md#reconsider-the-climb) after a new report. Compare an early return with a later one using only the evidence available at each decision ([SEC-088](https://github.com/shashjar/sector/issues/91)).
- [ ] Build another flight from reviewed segments. Vary workload, destinations or services without abandoning the original lesson ([SEC-089–094](docs/product/flight-queue.md#extend-the-kinds-of-flight)).

### Chair-fly the cockpit and maneuvers

- [ ] Operate the [seated cockpit](docs/product/flight-queue.md#rehearse-in-a-seated-cockpit) in place. The [seated view](tests/flight-fixture/README.md#inspect-the-cockpit) now supports leaning past the yoke, radio controls and a [measured GPS leg](lib/practice/flight/indications/README.md#read-the-navigator-during-cruise). Check control response and sustained rendering on hardware. Verify N458SP applicability separately before claiming a match.
- [x] [Prepare in cruise and compare what was open on first contact](lib/practice/flight/workload/README.md). Keep the original page, identify an unavailable broadcast, defer through traffic, then retry with a change of plan ([SEC-107](https://github.com/shashjar/sector/issues/110), [SEC-108](https://github.com/shashjar/sector/issues/111)).
- [x] [Practice full stops and fly home](tests/flight-fixture/README.md#fly-out-for-landings-and-come-home). Recheck fuel, reception and handoffs across visits. Compare one visual reference on final and resume interrupted end checks.

- [ ] Check the [eight takeoff and landing card designs](docs/product/landing-cards.md) against current FAA materials with an instructor before adding them to the exercise. Compare sight cues, energy management and reasons to discontinue. Keep the learner’s last available cue independent of the outcome.

### Learn an airport and build a traffic picture

[Traffic recall](app/practice/traffic/) supports freezing, placing contacts and comparing with the latest calls. The [fictional taxi exercise](docs/product/taxi.md#run-a-local-review) supports tracing, comparison and retry in review builds. KSQL taxi remains verbal.

- [ ] Have an instructor verify the [script, diagram and feedback](docs/product/taxi.md#release-checks) before making Taxi route available to learners.
- [ ] Change my taxi route on the diagram after amended instructions or a missed turn. Include unfamiliar signs, markings and hot spots, and let me follow progressive taxi instructions. SEC-046, 056 and 068 cover fictional amendments and recovery in the full flight.
- [ ] Extend the KSQL runway 30 drawing exercise to other runways and airports. Let me rehearse left and right traffic, entries, departures, sequencing and runway changes.
- [x] Draw fictional Alder Bend and its landmarks from the [left seat](tests/flight-fixture/README.md#inspect-the-field). Keep identity labels in review.
- [ ] Ask me to identify the airport, runway and traffic before revealing labels. Verify cue visibility at the actual viewing size first.
- [ ] Review the published [traffic recall flow](tests/traffic-recall.spec.ts) for acceptance. Freeze a scenario, place hidden contacts from the calls, reveal the picture and replay the sequence.
- [ ] Rehearse arrivals and departures at both towered and non-towered fields, including an unfamiliar airport at night

### Listen and talk on the radio

[ATIS](app/practice/atis/) already includes a full broadcast, three checked fields and a first-call self-review. [Readback practice](app/practice/readback/) checks typed fields in four scripted calls. [Listen first](tests/listen-first.spec.ts) compares a private answer to the original AI transcript.

- [ ] Give me a simulated push-to-talk radio with other traffic, frequency changes and a controller that responds to what I actually say. SEC-041–050 cover the conversation and SEC-075–081 cover optional speech and confirmation.
- [x] Carry a copied ATIS into a two-way Ground call in the [busy-channel preview](tests/flight-fixture/README.md#work-a-busy-channel).
- [ ] Rehearse flight following, handoffs, position reports and CTAF calls. See SEC-045–048, 092 and 093.
- [x] Mix in similar callsigns, blocked transmissions and amended instructions on Ground. Let me ask for clarification, say unable or request more time in the supported typed script.
- [ ] Extend readback feedback beyond listed answers. Test equivalent phrasing, similar callsigns, changed runway sides and numbers, and omitted holds before assessing free-form responses (SEC-013).

### Plan and rehearse a cross-country

- [ ] Let me work out weight and balance, density altitude, takeoff and landing performance, and climb before revealing the steps and sources. Extend the navigation log's cruise fuel calculation to include start, taxi, climb, descent and reserves.
- [ ] Change a passenger, baggage, fuel load, temperature or runway and show which margins changed. Flag inputs outside the published performance data.
- [x] [Fly to a second field](tests/flight-fixture/README.md#fly-to-a-second-field) with the aircraft symbol hidden in cruise. Use landmarks, time and heading to estimate position. Compare the estimate, actual track and fuel through shutdown ([SEC-091](https://github.com/shashjar/sector/issues/94)).
- [x] [Divert after a closure](lib/practice/flight/crossCountry/README.md). Recalculate the alternate from the actual turn. Carry earlier notes as history and request another handoff.
- [ ] Try a stronger headwind or lowering ceiling. Compare the decision to turn back, divert or discontinue with the calm-air closure.

### Practice judgment and emergencies

- [ ] Rehearse a rejected takeoff, engine trouble at different phases of flight, electrical faults, radio failure, deteriorating visibility and a passenger emergency
- [ ] Pause at the first symptom and ask what I noticed, what needs attention first, what can wait and which checklist applies
- [ ] Let me brief a passenger, coordinate with another pilot, explain a change of plan and practice asking ATC for help

### Debrief, prepare for a checkride and stay proficient

- [ ] Extend the lesson planner's [FAA Airman Certification Standards](https://www.faa.gov/training_testing/testing/acs) references to practice exercises. Track knowledge, risk management and skills separately. Leave in-air performance assessments to my instructor.
- [ ] Run a mock oral around a flight I planned. Ask follow-up questions, let me look up an answer and link feedback to the relevant source and edition.
- [ ] Build short review sessions from recurring mistakes, topics I haven't practiced lately and upcoming solo, cross-country, checkride or flight review goals
- [ ] Add recurrent practice for returning after a break, switching airplanes or avionics, carrying passengers and visiting unfamiliar or challenging airports
- [ ] Add instrument scenarios for copying a clearance, briefing a departure or approach, holding, changing an approach and flying a missed approach

### Keep practice separate from live operations

- [ ] Fill gaps in practice explanations with references to the [Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook), [Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and applicable aircraft documents. Let me flag a specific explanation for instructor review with its source attached.

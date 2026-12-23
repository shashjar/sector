# Sector product backlog

Keep ideas here until they have a scope and a way to verify the result. Track assignments and review in the [work queue](docs/agents/workflow.md). Check off a product outcome only after its slices are accepted. [Completed work through December 23](docs/completed.md) preserves the previous checklist and incident notes.

## Priorities across the product

1. [Check abbreviated callsigns at more airports and replace GPT-4o Transcribe before retirement](#transcription-and-callsign-matching)
2. [Verify that production instances share traffic requests and rate limits](#aircraft-and-traffic)
3. [Practice taxi clearances and build a traffic picture](#learn-an-airport-and-build-a-traffic-picture)
4. [Rehearse two-way radio calls and check my readbacks](#listen-and-talk-on-the-radio)

## Inbox

Capture the problem, who encountered it and what they were trying to do. Include a reproduction if possible. Leave private flight details and recordings out.

## Initiative map

| Product outcome | First assignments | Follow-up |
| --- | --- | --- |
| Reliable interpretation | SEC-001–004, 018 | Independent labels, approved comparisons and a reversible model migration |
| Shared traffic | SEC-005–006 | Authorized verification across deployed instances |
| Current data | SEC-007 | Paired releases and changeover checks |
| Airport practice | SEC-008–011 | Amendments, progressive taxi, pattern variations and traffic recall |
| Two-way radio | SEC-012–013 | Simulated exchanges, uncertainty and meaningful feedback |
| Lesson continuity | SEC-014–017 | Maneuvers, navigation, stored work and smaller screens |
| Regression prevention | SEC-019–020 | Browser coverage and audio failure cases |

The [roadmap](ROADMAP.md) groups later exercises by milestone. Start with one lesson a student can rehearse at home, fly with an instructor and revisit afterward. Keep monitoring focused on specific debugging questions.

## Transcription and Callsign Matching

- [ ] Get independent human review of the [listening notes](scripts/speech/radio.ts) and test abbreviated callsigns beyond KAGC. Track wrong links separately from correct links withheld for low confidence.
- [ ] Test and deploy a successor before [GPT-4o Transcribe retires on February 26, 2027](https://developers.openai.com/api/docs/deprecations). Include parallel runways and clipped callsigns.
- [ ] If Vercel AI Gateway credits run out, evaluate using OpenAI directly for transcription and Anthropic directly for callsign matching and instruction extraction.
  - The $200/month personal plans for [ChatGPT Pro](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) and [Claude Ultra](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans) each offer eligible subscribers $200 in monthly API credits. Claim each benefit separately and confirm the linked API organization's balance and model coverage before switching.

## Aircraft and Traffic

- [ ] Configure the [shared traffic store](docs/traffic-cache.md) in production if needed. Verify that separate instances share cached traffic and rate limits using Redis metrics. A CDN hit alone can't confirm this.

## Learning and Training

### Chair-fly the cockpit and maneuvers

- [ ] Add maneuver cards for normal, crosswind, short-field and soft-field takeoffs and landings. Let me compare sight pictures, energy management and reasons to discontinue an approach.

### Learn an airport and build a traffic picture

- [ ] Trace a simulated taxi clearance from parking on an airport diagram, mark hold-short points and runway crossings, then compare my route with the clearance
- [ ] Change my taxi route on the diagram after amended instructions or a missed turn. Include unfamiliar signs, markings and hot spots, and let me follow progressive taxi instructions.
- [ ] Extend the KSQL runway 30 drawing exercise to other runways and airports. Let me rehearse left and right traffic, entries, departures, sequencing and runway changes.
- [ ] Show a pilot's-eye view of landmarks, runway geometry and nearby terrain. Ask me to identify the airport, runway and traffic before revealing labels.
- [ ] Freeze a traffic scenario, hide the targets and have me place other aircraft using the calls I heard. Reveal their positions and replay the sequence.
- [ ] Rehearse arrivals and departures at both towered and non-towered fields, including an unfamiliar airport at night

### Listen and talk on the radio

- [ ] Give me a simulated push-to-talk radio with other traffic, frequency changes and a controller that responds to what I actually say
- [ ] Practice copying a full ATIS and using it on first contact. Rehearse flight following, handoffs, position reports and CTAF calls.
- [ ] Mix in similar callsigns, blocked transmissions and amended instructions. Let me ask for clarification, say unable or request more time.
- [ ] Check my own readback against the simulated clearance. Compare callsign, runway, hold-short instructions, heading, altitude, frequency and squawk. Accept equivalent phrasing and explain consequential omissions.

### Plan and rehearse a cross-country

- [ ] Let me work out weight and balance, density altitude, takeoff and landing performance, and climb before revealing the steps and sources. Extend the navigation log's cruise fuel calculation to include start, taxi, climb, descent and reserves.
- [ ] Change a passenger, baggage, fuel load, temperature or runway and show which margins changed. Flag inputs outside the published performance data.
- [ ] Fly the route on the map with the ownship symbol hidden. Use landmarks, time and heading to estimate position, then compare with the simulated track.
- [ ] Introduce a stronger headwind, a lowering ceiling, a closed destination or a lost checkpoint. Have me choose when to turn back, divert or land and update the plan.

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

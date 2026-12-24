# Takeoff and landing cards

**SEC-014 · Ground study proposal · 24 December 2026 · Instructor review pending**

What did you see that made you change your plan? Stop the scene there. A student can make a sound [approach decision](chair-flight.md#the-continuous-flight) without knowing where the wheels would touch.

## Try a short-field arrival

1. **Brief.** “Where is your aiming reference? What would make you abandon the approach? How would you check the escape path?” Ask the learner first. Leave aircraft targets open.
2. **Picture.** “On final to a short runway, you can see the threshold, your chosen paint stripe beyond it and the horizon. Your ground track follows the centerline. What should the stripe and airspeed do?”
3. **Pause.** “Airspeed is above your briefed range and holding there. Looking back outside, you see the gap between the horizon and the stripe growing.” Freeze before the roundout. Ask what changed, what the pilot would do now and how they would check the result.
4. **Compare.** Show the learner’s words first. A possible answer is “The stripe moved down while I was still fast. I can’t count on the landing distance. I’m going around. I’ll check the airplane’s response and flight path against our brief and report when able.”

The **last available cue** was the stripe moving down away from the horizon. On a steady glide this places the projected aiming point beyond the stripe. Excess speed adds float risk. Neither observation predicts a touchdown point or proves an overrun. With the outcome in doubt, discuss a timely go-around and reassess the runway or divert. If the student discontinued on speed alone, stop there. Leave the later sight cue out of their reasoning.

On retry, keep the stripe steady and speed within the brief, then show a vehicle entering the runway. In this fictional towered lesson the pilot goes around immediately. Even a prior landing clearance cannot resolve an occupied runway. Rejoining needs fresh instructions and another decision.

## Eight cards, one comparison

Use the FAA *Airplane Flying Handbook*, FAA-H-8083-3C (2021), throughout. Each row names the section and printed pages. In the chapter PDFs the number after the hyphen is the PDF page. These are original discussion prompts. Save the last column for review.

| Takeoff · chapter 6 | Outside reference and energy check | Reason to withhold or reject |
| --- | --- | --- |
| Normal Takeoff · 6-3 to 6-6 | How do two distant points on the runway line up? Is airspeed building with expected engine indications? | An engine indication turns abnormal during the roll. |
| Crosswind Takeoff · 6-6 to 6-10 | How do the upwind wing and centerline look as airspeed and control effectiveness increase? | The wing rises and the airplane veers despite correction. |
| Short-Field Takeoff and Maximum Performance Climb · 6-11 to 6-12 | Which reference shows runway used to accelerate? What climb is needed to clear the obstacle? | Still rolling at the briefed point where the airplane should already be airborne. Never force liftoff to make the point. |
| Soft/Rough-Field Takeoff and Climb · 6-13 to 6-14 | Which references remain visible as the nose rises? Surface drag slows acceleration. Early lift in ground effect can mask inadequate climb speed. | Surface suitability is unknown before entry, or acceleration falls short while still rolling. |

Brief the stopping margin **before** rolling. Never wait for a reference point if a hazard is already evident. Rejection here applies on the runway. After liftoff, use a separate aircraft-specific contingency discussion. See *Ground Effect on Takeoff* (6-10 to 6-11) and *Rejected Takeoff/Engine Failure* (6-14).

| Landing · chapter 9 | Outside reference and energy check | Reason to go around |
| --- | --- | --- |
| Normal Approach and Landing · 9-2 to 9-10 | What confirms the runway? Is the aiming reference steady relative to the horizon? Cross-check speed and descent trend. | The surface cannot be positively identified, or the approach has become unstable. |
| Crosswind Approach and Landing · 9-15 to 9-20 | A crab can track the centerline. As the nose aligns, is there sideways motion? Is added drag in a sideslip costing airspeed or increasing sink? | Drift or loss of alignment persists despite correction. Discuss a more favorable runway. |
| Short-Field Approach and Landing · 9-20 to 9-23 | What confirms obstacle clearance? Beyond the aiming reference, is there room for roundout, float and stopping? | The stripe and speed in the example leave the margin in doubt. |
| Soft-Field Approach and Landing · 9-23 to 9-24 | How quickly does the ground appear to close in? The aim is gradual weight transfer. Extra speed can prolong float. | Increasing sink compromises a gentle arrival, or float threatens usable room. |

Compare *Wrong Surface Landing Avoidance* (9-4), *Stabilized Approach Concept* (9-4 to 9-6, figure 9-5), *Estimating Airplane Movement and Height* (9-7), *Go-Arounds (Rejected Landings)* (9-10 to 9-12) and figures 9-22 and 9-23 (9-22). Keep the option to discontinue available throughout.

## Fit to the existing deck

Propose `takeoff-` and `landing-` IDs with `normal`, `crosswind`, `short-field` and `soft-field` suffixes in [maneuvers.ts](../../lib/practice/maneuvers.ts). Use one developing change per card. Keep the seven prompts. Set the **objective**, name traffic, surface and escape options in **clearing**, then confirm **entry** conditions. Pair **outside** with **scan** from the middle column. Brief **recovery** and the likely **errors** without giving away the event.

Keep [Picture and Pause](../../app/practice/maneuvers/Rehearsal.tsx) separate. Give `scene` before prediction and `change` before the learner’s response. Reserve `expected`, `recognition` and `correction` for comparison. Allow “I couldn’t see it” and an instructor question. Distinguish skipped, uncertain and unsafe responses. No automatic grade or flight readiness inference.

## Source check and review before publication

- **Edition checked.** Public third-party copies of the [title and preface](https://raw.githubusercontent.com/JeevarathinamSenthilkumar/AFH/1c473f9af35a603cf515789d6850a8b52d1e2160/pdf/front-matter.pdf#page=2), [chapter 6](https://raw.githubusercontent.com/JeevarathinamSenthilkumar/AFH/1c473f9af35a603cf515789d6850a8b52d1e2160/pdf/chapter-06.pdf) and [chapter 9](https://raw.githubusercontent.com/JeevarathinamSenthilkumar/AFH/1c473f9af35a603cf515789d6850a8b52d1e2160/pdf/chapter-09.pdf) agree on edition and contents. Scope is a generic nosewheel airplane. Manufacturer guidance takes precedence (6-1, 9-1).
- **Change checked.** The [20 October 2025 addendum](https://raw.githubusercontent.com/JeevarathinamSenthilkumar/AFH/1c473f9af35a603cf515789d6850a8b52d1e2160/pdf/faa-addendum-2025.pdf#page=3), pp. 3–4, flags rapid energy loss in high-drag, low-mass airplanes. Page 4 adds trim verification at 6-1 and wind risk, personal minimums and manufacturer recommendations at 6-7. Distinguish a demonstrated crosswind component (9-18 to 9-20), recommendations and applicable limitations. No direct chapter 9 edit appears in this copy.
- [ ] Recheck the [FAA index](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation), edition, changes and official chapter links before use. The network returned 403 on 24 December 2026. Currency and live FAA page anchors remain unverified. Keep mirror links out of the exercise.
- [ ] **Aircraft input missing.** In Aircraft notes, identify the airplane, current applicable flight manual or pilot’s operating handbook, supplements, revision and page. Verify configuration, trim, speeds, limitations, procedures and performance for the actual loading, conditions, runway and obstacles. Leave unsupported values blank.
- [ ] **Instructor input missing.** Review personal wind minimums, margins, rejection point, stability criteria, control transfer and go-around or escape plan. Rehearse early discontinuation, missed cues and retry. Check each prompt and accessible description against the pilot’s available evidence. Require [independent instructional and rights review](flight/evidence.md) before release.

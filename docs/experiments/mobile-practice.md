# Can I finish a decision with the keyboard open?

[SEC-015](https://github.com/shashjar/sector/issues/15) · 24 December 2026 · Baseline `cecd8af` · Synthetic data

**Reopening a timeline step keeps both exits reachable. The focused answer can all but disappear.** The [practice menu](../../app/practice/page.tsx) still reflows after the [large-text change](https://github.com/shashjar/sector/commit/c3d209c). In the lesson, clipped controls can still hold focus and pass a basic visibility check.

## Where students get stuck

Open the KSQL simulation, choose Circuit 2 and Five-minute drill. Mark Traffic ahead, focus Your response, reduce the height while typing and let the timer expire. Expect a readable answer through comparison and retry, visible exits, distinct cockpit targets and a clear start to debrief.

| Priority | Observed at 200% text | Evidence |
| --- | --- | --- |
| 1 · Finish a decision | At 320 × 380 the [header and timer](../../components/practice/DrillBar.tsx) leave 56 px for the lesson. At zero this drops to **8 px**. The 146 px field still holds focus, the original words and even a visible center point. At 320 × 320 the running lesson has zero height. End drill remains available. | `large-expiry.png` |
| 2 · Read the response | At 768 × 1024 the phase list and spacing reduce the field to 50 px including borders and padding. Letters stack vertically. At 320 × 640 [setup](../../components/practice/Setup.tsx) and the [lesson](../../components/practice/PracticeRoom.tsx) scroll sideways across 439 and 418 px respectively. Compare call clips the beginning of the example. | `tablet2-beforeKey.png`, `large-compare.png` |
| 3 · Review a moment | At 320 × 640 or 380 the [timeline dialog](../../components/practice/Timeline.tsx) spends 193 px on navigation and 443 px on the privacy notice and save action. Just 64 px remain for the separately scrolling note. | `large-note.png` |
| 4 · Locate a control | In Cockpit recall → Try example, [Study](../../app/practice/panel/Workspace.tsx) fits all six markers into **62 × 31 px** on the tablet. The adjacent list intercepts taps at the centers of Fit and Zoom in. At phone width, Practice and the arrow-key instructions extend offscreen. | `tablet2-study.png`, `large-find.png` |
| 5 · Identify the exercise | In [Flight debrief](../../app/practice/debrief/FlightDebrief.tsx), tap Try example after scrolling down. The view keeps the old scroll offset. At normal size the track is already above the viewport. At 200% the heading is 1,250 px above it. | `debrief-phone-entry.png`, `debrief-large-entry.png` |

## The way back

- Simulation stays visible through the drill. Finish it, open Review timeline, select the marked moment and type a Debrief note. At 320 × 380 use ← Timeline and reopen the row. The note survives. Both ← Timeline and Close remain reachable. Escape returns focus to Review timeline. Try from memory → Edit setup → All practice returns to the menu. On the keyboard-only path via Set up another practice, tab past Return to debrief at 320 × 380 and 200%. Only “All” fits onscreen when the 143 px All practice link takes focus. Enter still works (`keys2-returnLink.png`).
- Repeat with School parking → Taxi → 6. An unfamiliar route, as in [the practice flow](../../tests/practice.spec.ts). The timeline exits still work (`timeline-03-reopen.png`). In the separate Instructor Question, typing at 200% can scroll Close offscreen (`large-draft.png`). Shift+Tab reveals it. Escape returns focus to Question. Reopening restores the saved question without the unsaved edit.
- At normal size on the same phone, shrinking while typing initially exposes just 36 of 74 px of the response or note. Both can scroll fully into view.
- Cockpit and Skills & review anchors work. Tap the control in Practice with labels hidden, reveal another, then return via All panels. In the review-only track example, Home then Right selects point 2, Next selects 3 and declining to leave preserves feedback and its context flag.

## How to repeat the audit

Chromium 156.0.8078.79 · Playwright 1.66.1 · Local production build with both previews enabled. Used fresh contexts, touch and keyboard traversal, built-in examples and no live services. Tested 320 × 640 and 768 × 1024 at 16 px and 32 px root text. The standard desktop cases start at 1280 × 720. Reducing height to 380 or 520 px models the keyboard footprint. Browser panning and actual phone keyboards still need device checks. Captures are local only in `.cache/mobile/`.

Ran `npm run test:browser` against the running build with one isolated worker, unchanged specs and timeouts. All 18 requested cases passed across two runs (practice-home 3, practice 7, drill 3, debrief 5), plus panel 3 and timeline 3. The first run passed 22 of 24. The desktop menu test lacked the build’s Taxi flag and the airport-panel test timed out at 30 seconds. Both passed on rerun with `SECTOR_TAXI_PREVIEW=1` and `SECTOR_FLIGHT_PREVIEW=1` matching the build.

## Regressions worth adding

- [Drill](../../tests/drill.spec.ts) and [practice](../../tests/practice.spec.ts). Expire during entry, compare and retry. Assert field visibility through every clipping ancestor, room for a multiword line on tablet and no sideways pan in either lesson pane. Check the full focused return link.
- [Timeline](../../tests/timeline.spec.ts). Shrink with a note focused. Return, reopen and check focus, text, both exits and access to the save notice.
- [Panel](../../tests/panel.spec.ts) and [debrief](../../tests/debrief.spec.ts). Verify distinct targets, usable zoom controls and the initial view of the example heading and complete track summary.

## After the practice changes

The KSQL drill now adapts to available width and height in the learner’s text size. A short view lets the timeline notice and save action scroll with the moment. The list returns to the selected row. The compass buttons and strokes share a north-up coordinate system.

| Repeat at 200% text in Chromium | Earlier | Current |
| --- | ---: | ---: |
| 320 × 380 lesson height at expiry | 8 px | 214 px |
| 320 × 320 lesson height at expiry | 0 px | 166 px |
| 768 × 1024 response width | 50 px | 638 px |
| 320 × 380 note area height | 64 px | 295 px |

[Drill](../../tests/drill.spec.ts), [practice](../../tests/practice.spec.ts) and [timeline](../../tests/timeline.spec.ts) cover a focused response through zero, compare and retry, eight sketch directions, the instructor question and a private note. Check that all eight directions are at least 44 px square, the stroke follows the button and focus returns to the same row. These checks resize the viewport to approximate a keyboard. A physical phone, input method and assistive technology still need review.

## After the panel changes

The photo now uses the available width when the marker list cannot fit beside it. At 200% text the 768 × 1024 study photo grew from 62 × 31 to 742 × 371 px. The 320 px phone shows 294 × 147 px. At 2× and 4×, zoom holds the same point near the center within the scroll limits. Turning off transitions on the image also fixed a reduced-motion case where zoom used the previous image size.

In [the panel checks](../../tests/panel.spec.ts), rotate between attempts, try each marker with labels hidden and edit with the keyboard while the viewport shrinks. Confirm that hiding the answer leaves the target name and photo visible, and that the highlight agrees with the chosen point after zooming back to Fit. These are emulated Chromium views with a synthetic photo. Verify native keyboard, screen reader and pinch gestures on real devices.

## After the debrief changes

At 320 × 640, opening the example after scrolling used to put the heading over 1,000 px above the viewport. The recording now opens at the top with the track visible, also at 200% text. Moving between points or changing a plan preserves your place. Wide gaps in the track still represent missing evidence.

[Repeat the debrief checks](../../tests/debrief.spec.ts) with a keyboard and touch. Try a rejected GPX, replace a plan while editing feedback and check the selected point, flags, input focus and earlier plan. The short viewport approximates a software keyboard. Confirm file picker and virtual keyboard behavior on real phones.

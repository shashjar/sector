# Local flight under workload

[Access targets](../product/flight-verification.md#what-to-measure) · [Browser checks](../../tests/flight-access.spec.ts) · [Earlier practice audit](mobile-practice.md)

**Can a student find the transmitter and pause without dismissing a correction?** In Chromium at 320 × 374 with double text, yes. Choosing Your call paused the simulation at 01:10.20. COM 1 · TX 121.700, Paused, Cancel and the correction all fit. Escape returned focus to Continue call. The text and clock were unchanged on re-entry. Real phone keyboards and spoken feedback remain open checks.

The taxi and approach decisions came from separate preview runs at fictional Alder Bend. The checks measure app behavior. They cannot establish visual contact, pilot proficiency or safe aircraft operation.

## Findings and retest

| Reproduction on 6367d67 | Impact | Required retest |
| --- | --- | --- |
| **Blocked** · Local flight → West ramp → Text steps, 320 × 390. Copy ATIS, request taxi and return to Cockpit. | The clock, tabs, caption and pedals squeezed the workspace from 11 to 0 px. In 568 × 320 the caption pushed Brake below the fold. | Check the outside description and Pause. In landscape keep Brake, the view and Pause visible together even with the amended receipt and Wait here. |
| **Blocked** · Leave Radio before the amendment arrives. | Cockpit showed a partial transmission, but the only live Ground and ATIS logs disappeared with Radio. | Check for one live log per service with Radio closed and open. Listen for only the received portion, a separate fresh repeat and no duplicate ATIS on a station switch. |
| **High** · Correct an omitted hold in Radio at 320 × 374 with double text. | The top of the transmitter scrolled under Paused, even after Shift+Tab to Cancel. Changing the text size and keyboard height in the opposite order exposed another clipping case during retest. | Check the focused correction, transmitter and Paused together. Shift+Tab to Cancel, Escape, then Continue call. Verify the original draft and time. |
| **High** · Select a start, move focus away and force colors. | The selected label lost its only visible distinction. Four options wrapped as three plus one. Active tabs, pedals and gaze controls also relied on color. | Visible native radio marks on both Local flight and Ramp to hold. Two rows of two on desktop. Underlined pressed buttons in the station, with a separate focus ring. |

## Browser evidence

Chromium 156.0.8078.79 on Linux, Playwright 1.66.1, Node 22.24.0, one worker. Use the [local test setup](../testing.md) with `SECTOR_FLIGHT_PREVIEW=1` and `SECTOR_TAXI_PREVIEW=1` for both production build and test. Run `npm run test:browser -- tests/flight-access.spec.ts --workers=1`. The cases use [isolation guards](../../tests/flight-fixture/isolation.ts) and fictional inputs. Keep the sanitized captures under `test-results/` local.

- **Phone** · 320 × 568. See `draft.png` for the correction and `call-390.png` for the recovered view at reduced height. Pause stays pinned while the short portrait station scrolls. The interrupted call showed “taxi via Alpha, … Runway 18” in `moving.png`. No missing hold instruction appeared. The aircraft stopped at 0.00 m/s, 7.8 m clear. A fresh repeat, corrected readback and redrawn stop made Wait here available. At 568 and 569 × 320, Brake and Wait here fit beside the outside cue in forced colors (`landscape-568.png`, `landscape-569.png`). Long captions scroll within that strip. Open Radio for the full receipt.
- **Tablet** · 768 × 1024. In the rendered cockpit, two Chromium touch contacts applied Brake and Steer right (`tablet-holds.png`). Cancellation paused the flight. Both pedals released and the parking brake stayed set. The view remained visible on resume.
- **Desktop** · The 1340 × 854 keyboard selection remained visible after focus moved (`entry-contrast.png`). Native choices wrapped below the labels at 320 px and double text (`entry-zoom.png`, `departure-zoom.png`). The 1366 × 850 run used keys and named controls through an assisted return, negative contact and the landing receipt. A switch-style click on Go around and resume took priority over a focused draft. The clock advanced one 50 ms sample. Look right stayed selected and focus returned to Continue call. Pause worked. Sending the preserved draft required a new check (`inbound.png`, `around.png`).
- **Captions** · Chromium exposed one Ground log and one ATIS log with Radio both closed and open. An unchanged ATIS loop retained the same paragraph. Only one Tower log was exposed on final. The earlier landing clearance remained visible as a timestamped receipt after the go-around.
- **Evidence limits** · These are browser results with emulated touch, forced colors, reduced motion, doubled root text and a smaller viewport modeling keyboard space. The live tablet case supplies controlled animation frames. The stepped cases use the public clock without a WebGL canvas. A single log in the browser accessibility tree cannot establish what a screen reader spoke. No physical phone, switch, IME, screen reader, headset routing, comfort study or participant test.

**Retest on the revised preview** · All four access cases passed. Nine related browser cases passed across the assisted landing and short go-around, ATIS entry, seated amendment, three Ground checks and two private radio simulations. The mock listener fell back to captions on a stall and opening the radio in steps did not replay an earlier call. No actual audio was played. The focused clock, stepped view, taxi and receiver tests passed 76 of 76.

**Go-around retest** · In the first capture, “Going around” and the earlier “cleared to land” shared the screen. The recent words could be mistaken for current authority. Repeating the same final and draft now displays “Go-around · New landing clearance needed” next to the timestamped receipt. At 24:47.30 the receipt still reads 24:41. The live log, interrupted draft and rightward view survived the decision. All four cases passed again in the combined preview.

## Rotation during a cancellation

On a simulated phone, open Local flight, miss the other traffic and receive Tower’s cancellation. Rotate to 568 × 320. Only 6 of Brake’s 44 vertical pixels remained in view. The toolbar now shares a row when its contents fit, and the control strip reserves room for the centerline reference. At 568 and 569 px the [outbound test](../../tests/flight-outbound.spec.ts) checks Brake, Stop, the cancellation, the reference and Cockpit together.

At 200% text, the four station buttons could extend behind the receiver. At 576 px, Card was obscured. The station now wraps according to its own column width. At 576, 640 and 568 px, the test taps Card and Cockpit, verifies the active station, scrolls to Brake and checks that Stop stays reachable. These are Chromium touch and font-size checks. The device and screen reader checks below remain open.

## A return with a slow picture

In the [change of plan](../../tests/flight-diversion.spec.ts), the automated pilot was still looking for midfield after the controls became unavailable. A local reproduction held each graphics completion for at least 330 ms and kept another picture waiting during the join. At 21:43 the cockpit reported “The view fell behind” and the clock paused. That is a reason to stop advancing the exercise.

The [arrival fixture](../../tests/flight-fixture/arrival.ts) checks the visible cockpit controls between two-second advances and verifies the clock is running even with the cockpit hidden. Repeating the join with the 330 ms delay allowed each picture to finish. The pilot reached midfield at 21:57 with no pending draw. This is a check of the scripted sequence. See the [separate wall-clock measurements](flight-performance.md) for response times.

## Manual retest before expanding access

1. Use synthetic data in the isolated preview. Record build, OS, browser, device, text size, input, reader and motion settings. Repeat with NVDA and keyboard on desktop, VoiceOver on iOS and TalkBack on Android. Check large text, high contrast and reduced motion separately and together. Keep personal details and recordings out of the test.
2. With the screen obscured, identify the selected start and transmitter. Use the real soft keyboard to correct the hold. Try composing text, switching keyboards, rotating and canceling. Confirm no hidden focus, accidental key command or elapsed time. Find Paused and COM, return without losing the draft, then send once.
3. Follow the changed taxi case with Radio closed. Count heard Ground updates, repeated ATIS, misses and duplicate announcements. Check that the other callsign is distinguishable, interrupted words stay incomplete and Replay never grants a crossing. Repeat on a separate run with a physical switch. Confirm Brake and Pause remain accessible.
4. On the assisted return, report negative contact when appropriate. On final, start a draft, choose Go around, recover focus and check the radio before resuming the draft. Confirm the earlier landing receipt is recognizable as history and gives no new clearance.
5. Start with Text steps. Only if comfortable, compare a short stationary scan in the moving view. Try glance, lean, sit back and pause. Check the view remains steady without input and doesn't jump on pause, focus change or return to the room. Stop immediately on discomfort. Repeat with reduced motion only if comfortable. Keep the nonmoving path available.

Treat a lost or doubled instruction, missing safety control, uncommanded input, revealed answer or inaccessible pause as blocking. Retest both paths after any fix. Keep physical-device and assistive-technology sign-off open until those checks have evidence.

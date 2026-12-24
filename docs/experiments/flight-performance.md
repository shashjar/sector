# Local flight rendering budget

## Targets set before sampling

This is a diagnostic for [the gated practice route](../product/flight-verification.md#what-to-measure). The local reference is headless Chromium 156.0.8078.79 on Linux x86-64, AMD EPYC 9V74, four CPU equivalents, 16 GiB container limit. Use one worker, no network beyond the preview server, the same fictional trainer and the same daylight weather. Check the reported renderer. Desktop means 1280 × 800, device scale 1. Phone means 390 × 844, scale 2, emulated touch on that same host. No inference about a physical phone or laptop.

| Sample | Budget for this host |
| --- | --- |
| Fresh context, empty cache | Private lesson controls within 3 s. Enter to first seated picture within 6 s on desktop, 8 s on phone. Less than 2 MiB encoded JavaScript through first picture. Record worst observed cold start. |
| Running clock, uninterrupted window | Investigate p95 event to visible response over 100 ms or p95 animation frame interval over 34 ms. Report browser frames separately from new pictures. At 20 Hz a moving scene cannot supply a different physics pose every 34 ms. Target p95 spacing of new moving pictures at most 100 ms. Report nearest-rank p50, p95 and p99 with counts. |
| Time | At 1×, elapsed time differs from committed simulation time by at most one 50 ms tick plus endpoint sampling delay. Log protective pauses separately. No elapsed flight on a pause or background catch-up. |
| One connected flight, ten retries | Sample the retained JS heap after GC. Allow 64 MiB growth over the running start for the flight and its replay. Allow 16 MiB growth after warming the first retry. Investigate monotonic growth in listeners, nodes or contexts. No outstanding flight frames, GPU fences, streams or playback after leaving. |
| Changing quality | One outstanding scene image at most. Exact agreement of event traces, sign and frequency. No changed runway geometry, visibility, traffic, radio authority, time step or picking rules. A lost required view must pause. Recovery and resumption remain pilot choices. |
| Other routes | No simulator code or assets fetched on the live map or unrelated practice entry. |

Repeat the same procedure on modest physical hardware before drawing device conclusions. Retain a real 30-minute soak and ten retries there. Separate controlled flight time from actual elapsed time and do not extrapolate short samples.

## Reproduce locally

Use the same offline setup as the preview isolation tests. Never point this probe at a deployed service. Use a loopback origin, local fonts, Chromium and one worker.

```sh
export SECTOR_FLIGHT_PREVIEW=1 SECTOR_TAXI_PREVIEW=1 VERCEL_ENV=production
npm run build
rg -l 'practice/flight' .next/server/app -g 'page_client-reference-manifest.js'
npm run test:browser -- tests/flight-performance.spec.ts --workers=1
SECTOR_FLIGHT_PROFILE=1 npm run test:browser -- tests/flight-performance.spec.ts --workers=1 --grep 'wall clock' --repeat-each=2
```

Run the last command separately on an otherwise idle machine. Keep the JSON lines with the build revision. The regular test command exercises the following controls.

- Follow the original running West ramp entry, monitor Alfa, call Ground, brief the crossing, drive to Bravo, check the initial climb and return from Quarry. Request Echo, pass Delta and come to a measured stop. Correct the taxi route, interrupt end checks, observe a real switch mismatch and secure the trainer. Confirm the measured times and full parking record on both runs. This exercise starts with the engine running. The source-dependent pre-start remains withheld.
- Use controlled 0–200 ms browser advances between decisions with the original 50 ms model step. Preserve real GPU fence success. Supply only the presenter's accounting clock with 16 or 125 ms per completed picture. This forces contrasting graphics policies independent of simulator time. Run ten fresh attempts after the lower-detail trip. Record retained JS, backing stores, document and listener counts after CDP garbage collection. Monitor real fence creation and deletion, context loss, default framebuffer draws and outstanding animation callbacks. Count callbacks after the test frame pump is installed, excluding that harness. The isolation checks reject media and storage access.
- Set the seat datum 35 m before Alpha's Runway 18 line in a separate private jig. Look 21° left and 1° down at 2.5× magnification. Check the real draw settings, read the red 18-36 sign, then inspect COM 1. Compare pilot-facing descriptions and screenshot pixels for the red plate, white digits, pavement, yellow line, active and standby displays. These pixel checks detect missing regions. A person still needs to verify what the digits actually say.
- Simulate missing graphics, resize across orientations, dispatch a visibility suspension, lose a real WebGL context and delay a successful fence signal. Check preserved controls, deliberate recovery and no background catch-up. Restrict map and drill visits to their local document and static build assets. Check the lesson bundle markers against a positive preview response.

### Interpreting the clock windows

Each run starts a fresh browser context. Measure navigation to a checked lesson choice, then activation to the first seated picture and encoded script sizes. Exercise West ramp for 15 wall seconds with the parking brake set, alternating 10% and idle by direct button activation every 500 ms, waiting for the prior response. Separately observe 20 seconds of cruise from 14:40.35. This uses the native clock, the normal lag stop and no frame injection. One slow interval must never trigger automatic Resume.

Count browser animation intervals using monotonic wall time. The first animation opportunity after the pressed state changes approximates the DOM response. Separately time the first subsequent presentation with physical controls aligned. A presentation is submission of the completed image to the default framebuffer. Neither measure includes hardware input delay, display scan-out or human response. For a moving scene compute spacing between successive presentations. Use nearest rank within each device and scene. Read committed centiseconds after pausing and switching to steps. A protective stop invalidates continuous timing for that window and must be shown separately.

## Local observations · 2026-12-24 UTC

Use Alder Bend revision 1, content revision 1, seed 7. The West ramp entry uses the default normal taxi and local departure. The supplied Cruise example replays the normal entry. Chromium used SwiftShader, a software renderer, at both sizes. All windows below use the production Next build, daylight Local flight and a single quiet worker. Times are milliseconds. Each distribution gives observation count followed by p50 / p95 / p99. For the ramp the two responses show the same activation at the button and at the aligned 3D lever. For cruise the picture column is spacing between fresh presentations.

### Before the change

The baseline included the access review (SEC-085) on `c40a653`. Worst observed route time was 751. Enter to picture reached 5,222 desktop and 5,672 phone. Each context fetched 587,405 encoded script bytes through that picture.

| Window | Browser frames | Button response | 3D lever or cruise spacing | Wall − committed |
| --- | --- | --- | --- | --- |
| Desktop ramp | 887 · 16.6 / 22.2 / 26.2 | 28 · 48.5 / 71.1 / 76.1 | 28 · 165.3 / 415.3 / 434.4 | 8.5 |
| Desktop cruise | 1,142 · 16.6 / 20.8 / 50.6 | — | 224 · 83.3 / 134.2 / 232.3 | 11.5 |
| Phone ramp, second entry | 856 · 16.7 / 23.6 / 41.9 | 28 · 47 / 66.8 / 71.7 | 28 · 216.8 / 434.8 / 473.2 | 305.5 |
| Phone cruise | 1,121 · 16.7 / 21.3 / 50.2 | — | 208 · 83.4 / 176.1 / 299.4 | 13.8 |

The first phone ramp entry stopped after 341.4 wall milliseconds with only 50 committed. No button sample was possible. A fresh context completed all 28 inputs. Its last browser interval was 243.7, leaving the observed time gap 11.8 beyond even one tick plus that interval. Count this as a miss. The measured 3D responses also justify investigating a bottleneck that the browser frame figures alone would miss.

### Rejected scheduling experiment

A trial submitted an already queued draw on a zero-delay task after presentation. Only four of eight fresh windows completed. The repeated desktop ramp and cruise finished, as did both phone cruise windows. The first desktop ramp and cruise paused after 12.18 s and 6.14 s. Both phone ramp attempts paused after 1.11 s and 7.53 s. The completed desktop ramp produced a faster 273.2 ms p95 lever response, still above budget. Stops this frequent made that tradeoff unacceptable. I removed the task. Short software-renderer runs cannot establish a single cause for the stalls.

### Final renderer · quiet repeats

Four of eight windows ran to the intended duration. Both desktop cruises stopped early. Each second ramp paused with one untimed input still awaiting presentation. Paused rows describe only the observed portion. For a count of one, all three percentiles use the same observation. A dash means there was no measurement.

| Window | Wall / committed | Browser frames | Button response | 3D lever or cruise spacing | Wall − committed |
| --- | --- | --- | --- | --- | --- |
| Desktop ramp 1 | 15007.8 / 15000 | 874 · 16.6 / 23.1 / 35 | 28 · 49.8 / 90 / 94.6 | 28 · 170.3 / 463.6 / 586.4 | 7.8 |
| Desktop cruise 1 | 11192.5 / 10800 | 633 · 16.7 / 20.9 / 37.3 | — | 122 · 83.3 / 119.4 / 315.5 | Paused |
| Phone ramp 1 | 15007.1 / 15000 | 898 · 16.6 / 22.3 / 25.2 | 28 · 49.8 / 68 / 68.1 | 28 · 180.7 / 233 / 400.8 | 7.1 |
| Phone cruise 1 | 20002.8 / 20000 | 1138 · 16.6 / 22.3 / 41.4 | — | 193 · 84.6 / 182.6 / 361.5 | 2.8 |
| Desktop ramp 2 | 1472.9 / 1150 | 70 · 16.4 / 29.9 / 244.4 | 1 · 65.4 / 65.4 / 65.4 | 1 · 728.3 / 728.3 / 728.3 | Paused |
| Desktop cruise 2 | 997.3 / 600 | 40 · 16.9 / 23.5 / 336.7 | — | 3 · 103.8 / 132.3 / 132.3 | Paused |
| Phone ramp 2 | 750.3 / 400 | 24 · 16.7 / 128.8 / 256.2 | — | — | Paused |
| Phone cruise 2 | 20014.3 / 20000 | 1168 · 16.7 / 22.9 / 36.1 | — | 182 · 99.8 / 167.2 / 360.1 | 14.3 |

The eight cold starts met the local caps. The route took at most 1,543 ms. Enter to first picture reached 5,979 ms on desktop and 5,897 ms on phone. Each fetched 587,831 encoded script bytes. This measures the renderer after removing the scheduling experiment. A subsequent change limited to restoring focus on graphics failure was exercised separately in the mounted cockpit.

The four complete windows met the clock and browser frame targets. The button responded within budget on both complete ramps. **The 3D lever and cruise picture cadence missed the 100 ms target in every complete window.** Neither this sample nor the rejected experiment establishes a sustained real-time improvement. A passing diagnostic command confirms that the measurements were collected. It cannot certify this device for real-time flight.

For this software-rendered setup, choose **Text steps** for sustained practice. Before recommending 1× use, repeat on a physical modest phone and laptop with hardware graphics, including the 30-minute continuous run and ten retries. Measure presentation to the pilot independently of button state.

### Repeat after landing practice

At [`c8e3c70`](https://github.com/shashjar/sector/commit/c8e3c70ce92f5bb88843ed346834da48d7f01eaf), the controlled test again matched the events of two 33:39 flights and checked ten retries. After the browser suites finished, I ran the four wall-clock probes twice on the same local preview build with one worker. Chromium used SwiftShader for every window. The phone rows emulate a 390 × 844 viewport with touch. The pilot tried the ramp for 15 s or cruise for 20 s.

Times are milliseconds. The first picture interval begins at entry. The wall clock starts at Resume. On the ramp the last timing column measures a throttle command until the new lever position is shown. In cruise it measures time between pictures. A dash means there was no measurement. A pause ends the window.

| Window | First picture | Wall / committed | Frame p95 | Samples | Lever or picture p95 | Result |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Desktop ramp 1 | 3966 | 15006 / 15000 | 23.1 | 28 | 400.4 | Complete |
| Desktop cruise 1 | 7480 | 10301 / 10000 | 21.5 | 104 | 146.7 | Paused |
| Phone ramp 1 | 3181 | 5996 / 5700 | 26.1 | 10 | 584 | Paused · input pending |
| Phone cruise 1 | 5723 | 20007 / 20000 | 19.8 | 239 | 117 | Complete |
| Desktop ramp 2 | 3736 | 15003 / 15000 | 23.8 | 28 | 416.6 | Complete |
| Desktop cruise 2 | 9604 | 20004 / 20000 | 24.1 | 149 | 249.2 | Complete |
| Phone ramp 2 | 5670 | 6147 / 5700 | 31.9 | 9 | 730.6 | Paused · input pending |
| Phone cruise 2 | 6930 | 7691 / 7350 | 24.6 | 55 | 200 | Paused |

Four of eight windows completed. All four exceeded the 100 ms picture target. On both completed ramps, the button reacted much sooner than the 3D lever. Button p95 was 109.3 and 67.3 ms. Both desktop cruises also exceeded the 6 s first-picture budget. All eight route loads stayed under 1.7 s and fetched 604,636 encoded script bytes each.

Use **Text steps** for a sustained rehearsal on this host. The clock matched the intended duration in all four complete windows, but that alone cannot establish a useful instrument scan. Test on a physical phone and a laptop with hardware graphics before drawing conclusions about student devices.

### What changes at the seat

Only the presenter observes draw time. The first level removes the decorative ground grain and sky highlight after a draw over 34 ms. Over 90 ms it also drops multisampling. Image dimensions at the chosen render scale, all field and aircraft geometry, the sign atlas, instruments, atmospheric cutoff and sight tests stay intact. The existing renderer caps scale at 1.5 even on the emulated 2× phone. The shared hangar material also shades other aircraft, so its surface stays unchanged. Entering a paused instrument inspection requests one full-quality draw, even when the radio settings and camera are unchanged. It may wait behind the current draw. Live quality recovers after 45 consecutive draws at most 25 ms each or after idle. Three slow samples extend the idle reset from 0.4 s to 2 s to avoid reallocating between deliberate control changes.

A single GPU fence bounds unfinished work. The next requested picture replaces any queued sample. After the current picture reaches the canvas, the next draw waits for an animation frame. Selection still waits for matching visible and prepared controls. Canvas `aria-busy` tracks camera and physical control alignment. A position-only change can leave an older picture showing while this attribute is false. Neither that flag nor the updating cue proves a current outside view. The small visual updating cue waits 250 ms, ignores pointer input and never announces each refresh.

Five consecutive reduced pictures taking over 250 ms each with a newer live request already waiting would leave the pilot looking at old information for over a second. The view then falls back to the text panel. Completed draws that lose power or radio validity before presentation count toward this limit on an unchanged, visible surface. They never reach the canvas. Repeated quick cancellations can still delay a fresh picture. The limit measures consecutive slow draws, with no separate maximum age for the last valid picture.

A fence with no successful reply has a separate allowance of six visible seconds on first load, 2.5 s thereafter, counted in bounded polling intervals.

A graphics failure interrupts active flight once per renderer, even if the pilot has hidden the canvas behind Radio or Card. Retry is available while paused during taxi or flight. The pilot can also choose **Pace and coaching → Text steps**. No automatic resumption, new traffic sighting, radio permission or control input comes from a presentation.

### Pilot-visible checks

- At each quality level I could read **18-36** and see the yellow taxi centerline. This magnified view at 35 m does not establish whether a learner can distinguish the solid and broken stripe pairs on the holding marking. Inspecting COM 1 separately showed **121.700** active, **121.400** standby and the TX and RX lamps. The lowest setting leaves harder edges at the knobs. An experimental change to draw the sky last hid the pavement while the red sign and its description remained correct. It was removed and the pavement is now checked independently.
- At 320 px without WebGL, the initial retry failed cleanly. Resume and throttle still worked. Changing to steps retained 00:04.00. At 390 × 844, 844 × 390 and 1280 × 800 the backing surface matched the measured canvas at scale 1. Synthetic background suspension advanced no time. Losing the actual context in Chromium while running paused the session and moved focus to Retry. The fresh canvas stayed at 00:02 until Resume.
- On a 390 px phone with Radio visible, losing the hidden canvas while holding Brake originally let the timer advance from 00:01 to 00:02. The direct fault signal held it at 00:01, even with another second of frames delivered from the same event. After deliberate Resume the pilot could reveal text controls without a second interruption. Throttle stayed at 10%, Brake released and the timer reached 00:03.
- A separate held-starter test caught focus falling to the page when pausing disabled the switch. Capturing its owner before releasing input restored focus to Retry without taking it from an external draft.
- Delaying a ready fence by 350 ms preserved the running control. A blocked fence stopped once with idle throttle retained. Repeated stale 275 ms pictures also paused. Controls still worked in text after deliberate Resume. These probes change only presentation or visibility in the test page.

### Connected flight and retries

The two scripted flights agreed at Bravo (08:21), on final (25:19), at measured contact (26:35.98 as displayed) and secure at West ramp (33:39). The taxi strip, visible Ground and Tower receipts and return record matched exactly, including the Ground repair, interrupted checks and changes of switch position.

The full-detail trip resolved multisampling on all 50 submissions. The constrained trip used it on 11 of 112 through review. Controlled time compresses different numbers of committed ticks into a displayed picture. These draw counts establish an actual quality difference only.

| Checkpoint | Retained JS MiB, full / constrained | Backing stores MiB | Constrained DOM nodes / listeners |
| --- | --- | --- | --- |
| West ramp | 10.1 / 10.0 | 7.8 | 787 / 413 |
| Bravo | 12.8 / 12.8 | 7.8 | 1,086 / 426 |
| Final | 15.2 / 15.3 | 7.9 | 1,257 / 481 |
| Review | 13.9 / 13.9 | 1.9 | 4,249 / 389 |
| Retry 1 | — / 13.1 | 1.9 | 919 / 360 |
| Retry 5 | — / 13.5 | 1.9 | 1,759 / 404 |
| Retry 10 | — / 13.9 | 1.9 | 1,759 / 404 |
| All practice | 12.6 / 13.3 | 1.9 | 392 / 355 |

The paired exercise and retries took about 2.9 minutes on this host. Each fresh retry returned to West ramp at zero, resumed for 500 simulated ms and stopped for review. Retained heap rose at most 5.3 MiB to the largest flight sample and 0.8 MiB from retry one to ten. The review retains the original and four recent tries. Nodes and listeners rose with that history, then stayed flat from retry five through ten. This is a bounded sample, with no claim about driver memory or long-term heap stability.

At most one GPU fence was pending at a time. On exit all 12 contexts used in the retry exercise were retired, with no outstanding flight frame or GPU fence. We used the text radio. The harness rejected media access and no playback was requested. No submission count changed over another five seconds of controlled time. Separate tests check late fence and context callbacks after cancellation or disposal.

The preview positive control had three matching scripts of 14. The map had zero of 12, Practice zero of seven and KSQL zero of nine. A separate search for `practice/flight` across all 25 production page client-reference manifests found only the flight page. Neither the markers nor scene assets appeared on those other entries. This probe does not attribute shared framework utilities or CSS. Application data services and map tiles were blocked in this check.

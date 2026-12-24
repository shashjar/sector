# Reviewing a flight lesson

The review page lives at `/practice/flight`. Set `SECTOR_FLIGHT_PREVIEW=1` for both the build and browser run. Leave it unset to verify the 404. The taxi switch is independent. No navigation item, URL parameter or stored preference selects a flight lesson.

```sh
SECTOR_FLIGHT_PREVIEW=1 npm run build
SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- tests/flight-room.spec.ts --workers=1
```

## Register a lesson

[Radio.tsx](../../app/practice/flight/Radio.tsx) selects one local `FlightLesson<World, Command, DueEvent, Seat>` at the client boundary. Keep a different selection in its own build or test entry. [FlightRoom](../../app/practice/flight/FlightRoom.tsx) owns timing and disposal. Pass a paused [session](../../lib/practice/flight/session/index.ts) factory and a pure `observe` projection that returns only facts the pilot can see or hear. Keep pending events and unheard transmissions out of every view, including accessible text.

- Register `view`, `panel`, `radio`, `coach` and `voice` independently in `slots`. Use a module-level `lazy(() => import("./Editor"))` for optional components. Each has a loading state and an unavailable fallback. Keep module initialization free of side effects.
- Call `edit()` to pause for a draft. `cancel()` closes editing and leaves time paused. For **Discard and resume**, clear the draft and call `resume()`. For **Send and resume**, call `send(command)` once. A true result means queued. Clear the draft only after observing the committed turn. Hiding or losing focus before the next step cancels uncommitted input.
- Render from the supplied seat and tick. Use `controls.signal` to discard pending work for the current radio turn. Clean up on unmount too. The clock pauses on blur, hide or lag. No background time is applied on resume.
- Bind [held controls](held.tsx) to `controls.input` while running. It survives radio turns. Pass its own `input.signal` to the binding, call `input.enqueue(frame)` once per synchronous gesture and call `input.pause()` on lost ownership. Never retain the binding for deferred events. Pausing cancels all uncommitted commands and releases held inputs through the model’s `release` function. Entering a new attempt requires a fresh binding.
- **Stop** freezes submitted turns and opens `review` with read-only history and the count of omitted events. It has no command channel. **Restart** and **All practice** ask before discarding. Restart creates a fresh run. Leaving the page clears the session.

## Mount a component privately

The [example entry](example.tsx) renders a sample lesson in `#fixture`. Its [editor](Editor.tsx) loads independently of a deliberately missing coach. A component test can also render just one adapter. Supply a local test entry path to [mountFlight](mount.ts) in Playwright, as in [the room test](../flight-room.spec.ts).

The helper bundles the test entry in memory with the Vite installation used by Vitest. Playwright intercepts one request for the existing Practice page in this tab, retains its styles and fonts, and substitutes an empty document before injecting the bundle. No fixture is served by Next. Exercise real route navigation separately. Keep test inputs synthetic and block service requests.

## Fly the short radio exercise

Enter the paused West ramp session, choose **Your call**, type a taxi request and choose **Send and resume**. Leave out the position. After Ground asks, supply it with the full aircraft identifier. Read back the runway, route and crossing first. Supply the missing stop when prompted. Use the [exact turns](../../docs/product/radio.md#the-same-student-two-openings) to reproduce this test. The airplane stays parked.

**Stop** reviews the calls sent so far. The worked request and readback have separate gates. Repeating an identifier or asking for a repeat does not reveal the readback. Select **Try again** to return to the same paused start. Include the position this time. Stop again to compare the two conversations. The clock restarts, while the earlier words remain in the review for this session only.

A lesson that sets `retryFromEntry` asks the host to make one entry checkpoint. Retry forks from that checkpoint and remounts each slot. Only the last five prior pilot projections are kept in `review.previous`. Closed attempts have no command channel. A new run clears them. An adapter can check `submitting` before offering a second call and use `review()` at the end of an exchange to invoke the same stop as the header.

Run both room and radio checks against the enabled build.

```sh
SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- tests/flight-room.spec.ts tests/flight-radio.spec.ts --workers=1
```

The 320 px test shortens the viewport with a draft open to approximate a touch keyboard. Recheck input methods, announcements and keyboard obstruction on physical devices before release.

## Check a radio transfer

The [COM bench](com.tsx) lets you start and finish each call by hand. The [browser test](../flight-com.spec.ts) uses `fixtureTest` for network, URL, media and storage checks around a private mount. It stays separate from the parked West ramp lesson.

1. At the 27 hold, begin and finish the Ground call. Acknowledge with “Contact Tower 119.85, Skyhawk 734KT.”
2. Enter 119.850 in COM 1 standby. With 121.700 still active, “Alder Bend Tower, N734KT holding short of 27” gets no response. Transfer and try again. A checked-in call grants no runway access. For a **monitor** instruction, switch and listen.
3. Try transferring away and back during a call. A receiver must stay on the frequency from start to finish. If both radios hear it, deliver it once. A **Cruise setup** exercise starts with separate COM 1 transmit and COM 2 weather tuning.

Capture `routeCom` at the start of a transmission. The host verifies the run and turn, coverage, overlap and delivery before passing words to the handoff model. Only fully received words belong in the transcript. See [COM routing](../../lib/practice/flight/com.ts) and [flight timing](../../docs/product/flight/contracts.md).

## Inspect the field

Run `npm run test:browser -- tests/flight-outside.spec.ts --workers=1` against a current build. The [private entry](outside.tsx) supplies poses, weather and a review toggle. Use the arrows to look, Shift and arrows to lean, Page Up / Page Down to move forward or back, and Home to recenter. Try **Fork** and glance left before magnifying. At **Stop**, look 10° down to inspect the solid and dashed lines. A cue too small to resolve cannot count toward recognition. Compare to the [sight lines](../../docs/product/flight/flight-deck.md#rays-to-test-from-the-seat).

The initial performance check used 20 supplied approach frames at pitch 4.8°, moving from 2,700 m to 170 m before the threshold in 110 m steps, with four warmups. The height in meters is `12 + distance * tan(3°)`. At device pixel ratio 1 each frame used 8 draws and 28,830 triangles. These are shared Linux Chromium software WebGL measurements in milliseconds. Forced pixel readback includes waiting for drawing to complete.

| Drawing area | Median / p95 JS submission | Median / p95 input to readback |
| --- | ---: | ---: |
| 1280 × 720 | 0.2 / 0.6 | 272.7 / 865.3 |
| 320 × 329 | 0.3 / 0.7 | 96.9 / 197.6 |

This checks snapshots. Measure sustained frame time, controls and thermal behavior on target devices before relying on continuous motion. Browser tests also cover loss of the graphics context, unmount, a fresh mount and the descriptive alternative.

## Inspect the cockpit

Use the [seated fixture](interior.tsx) through the same private mount. Run `npm run test:browser -- tests/flight-interior.spec.ts tests/flight-outside.spec.ts --workers=1`. These are paused observations of fictional Trainer A. The reference dimensions, eye movement and pitch signs are in the [flight deck specification](../../docs/product/flight/flight-deck.md).

1. At **Approach**, compare **Forward**, **Scan**, **Down** and both side windows. At **Bank**, the panel stays fixed. The outside horizon and the attitude sphere both rise to the right. Inspect the attitude indicator, then return to the previous gaze.
2. Move the seat sideways. Look past the yoke to see the ignition. Try **Engine, brake and flaps** in the lower group. At **Cold**, check which controls stay in place and which indications go dark.
3. On a narrow screen tap COM 1. **Fit** keeps the face together. **Detail** lets you pan across the numbers. **Text view** gives readings and control positions. A lost graphics context opens this alternative. Retry with a fresh canvas without changing the observation.

All meshes, scale markings, placards and synthetic examples are authored in this repository. No member aircraft imagery, manufacturer artwork, external texture requests or copied procedures are involved. The private entry bundles Three.js under its MIT license. The in-memory browser fixture including React was about 251 kB compressed, about 37 kB above the exterior fixture. It loads on private mount and adds no graphics import to the short radio exercise.

### Measurement limits

Alternate **Approach** and **Bank** for four warmups then 20 samples per size at pixel ratio 1. Count draw calls and triangles in the shared outside and cabin passes. Time the rendering callback, then run separately with a one-pixel WebGL readback at the end of each draw. The latter forces completion and stalls the pipeline. Values vary with system load.

| Drawing area | Draws | Triangles | JS submission median / p95 | Input to readback median / p95 |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 720 | 139–143 | 93,189–93,677 | 18.7 / 43.1 ms | 533.5 / 1,171.7 ms |
| 320 × 376 | 124–130 | 89,081–89,583 | 44.5 / 104.7 ms | 348.1 / 1,017.7 ms |

Shared Linux Chromium with software WebGL took 2.96 s from document start through first submission. In the second run, the first forced readback finished at 6.27 s. These figures include local setup. There is no evidence yet for a sustained frame rate on a personal computer or phone. Retain a readable alternative, honor the [clock’s lag pause](../../lib/practice/flight/session/index.ts) and measure control latency on hardware before relying on continuous flight.

The seated view uses the same geometry for sightlines and picking. Calculating local bounding boxes once lets the raycaster reject distant faces. In three paired 60-view runs, average time computing descriptions fell from 42–47 ms to 2–5 ms. A separate 93-view comparison across approach, ramp and bank found identical text.

The [geometry check](interior/measure.ts) inspects actual hands, cards, the attitude sphere and flags in the browser. Two additional WebGL mount checks each tracked 359 unique resources. Each was released once. Both runs ended with zero renderer geometries or textures, and no remaining cabin meshes or lights. Also test context loss, focus and the fallback on target hardware.

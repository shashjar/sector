# From contact to the West ramp

**Private simulation · Alder Bend 1 · Trainer A 1 · instructor review pending.**
[Field](../../../../docs/product/flight/field.md#land-and-return-by-a-different-route) · [Model](../../../../docs/product/flight/trainer.md) · [Handoff](../../../../docs/product/flight/contracts.md#full-stop-and-handoff) · [Review limits](../../../../docs/product/flight/evidence.md) · [Browser mount](../../../../tests/flight-fixture/parking.tsx)

The pilot chooses when to slow, which exit to take, when to report clear, how to brief and follow Ground’s instructions and which settings to check. A simulated crew executes each chosen trace, including braking to the named stops, and handles fixed radio turns. Flight time advances in 50 ms steps during each maneuver. Decisions and radio turns take no time. A pause can leave the airplane moving. No operational procedure, radio assessment, traffic separation claim or saved history.

## Two runs

- **Case A.** Slow for Delta. Turn left and try to report clear. Check the tail on the diagram. Continue to the stop, report, switch to COM 1 and request taxi. Compare a wrong readback with a correct one followed by a left turn at Foxtrot. Retry and turn right. Take the original spot.
- **Case B.** From review choose **Next case**. Coast past Delta, then slow for Echo. Take Echo, wait for the new route and turn right onto Foxtrot. An unheard change withdraws the old assignment. Ask Ground to repeat it and compare stopping at the old spot with the assigned one. The alternate stand at (−624, −260) exists only for this exercise. It lies 24 m before the original on the final straight.
- A carried-in radio setting can prevent a call. **Assisted tuning** is available only while stopped for Tower or the initial Ground request with no two-way path. It selects the station and mic, restoring muted audio to 35%. It sends nothing. If the path remains unavailable, the exercise ends unresolved.
- At the assigned stop compare the **final settings** with the fictional cold fixture. Verify the parking brake separately, the stopped engine and configuration with the visible tachometer, and the isolated electrical system with all three switches. Use **Wait 4 seconds** for instrument lag or flap travel. Set the sheet aside, change a verified switch twice, then return. A dark radio or stopped engine alone cannot finish the exercise. The three observation groups use the shared checklist without a memory comparison. No disputed pre-start item or downstream procedure is supplied.

## Transfer one interval

`enterRollout(input, { releasePitch, brake })` accepts an approach intersection on 27 after the caller processes traffic, withdrawals and landing authority. Keep that evidence and the attempted contact separately. On failure suspend for review. The host supplies the committed systems step, its delivered drive, physical flap position at interval start, prepared weather, and `priorIndications` at tick − 1. Only the remaining fraction spends wheel time. Release lowers pitch at 4°/s. No steering or new power command enters this fraction. The result carries one end-of-tick indication update, the same systems object and a nullable sweep. At exact tick end the ground position, velocity and attitude transfer unchanged.

Use `acceptTouchdown` for the narrower **assisted** trace. Start before Delta, aligned within 10 cm of the axis, with an engine running, clear daylight, at least 10 SM visibility, matched 29.92 inHg and steady calm or supported direct headwind. No position or fuel reset. The isolated `beginParking` supplies a synthetic contact at (650, 0), 30 m/s west, COM 2 on Tower, a spent landing approval and clear traffic. The main exercise does not run the pattern. A future continuous host must own ongoing conditions, COM paths, controller and aircraft time together. Never run an entire assisted leg across a scheduled event.

## What to check

The rollout passes through both protected areas under the supplied 27 landing. The full swept rectangle counts. Neither trace grants a taxi crossing. Stops use 10 cm and 0.05° tolerances only at authored anchors, with zero measured speed. Touching a protected boundary is always unresolved. The Foxtrot stop at (−640, −140), 20 m west of the Echo merge, is a pause in this exercise. Its amendment can replace only the untraveled final term. All movement history stays separate from received instructions.

| Branch | Tick | Evidence |
| --- | ---: | --- |
| Normal | 1 | Contact. No surface fraction left. |
| Normal | 502 → 676 | First overlap with 18, then the entire aircraft clear of 18. |
| Normal | 1150 | At x = −229.8 m and 4 m/s, the Delta tangent is still ahead. |
| Normal | 1504 | Seat y = −59.184 m, nose beyond the line, tail 7.016 m inside. |
| Normal | 1540 → 1648 | First fully clear of 27, then stationary at (−250, −80). |
| Normal | 1888 → 3935 | Foxtrot turn, then verified westbound stop. |
| Normal | 5729 | Stopped at (−600, −260), 1755.663706 m since contact. Shutdown checks open. |
| Normal | 5730 → 5816 | Seven settings changed, four seconds for lag. The three separate checks can now verify. |
| Interrupted | 5817 → 5818 | Battery on, then off with the sheet aside. Brake and engine stay verified. Electrical must be checked again. Ending here leaves shutdown unresolved. |
| Early stop | 1554 | Braked at the nose cue. Seat y = −64.184 m, tail still 2.016 m inside. No handoff. |
| Missed Delta | 661 | At x = −231.1 m and 23.4 m/s, no reversal or automatic turn. |
| Missed Delta | 1726 → 2263 | Stopped at (−600, −80), then on Foxtrot. No Delta-to-Echo taxi segment. |
| New stand | 3937 | After a fresh repeat and changed brief, stationary at (−624, −260). Total 1731.663706 m. |

For the normal roll, speed drops from 30 to 4 m/s at 0.52 m/s² over 850 m. For the coast, use 0.2 m/s² until past Delta. Echo is 350 m farther west. Both original routes measure 1630 + 40π m, four 20 m quarter-turns. The alternate ends 24 m sooner. A wrong pedal input at the junction brakes immediately through 5 m on a 20 m arc. Heading changes by 0.25 radians toward the east. No onward link is invented.

Run `npm test -- lib/practice/flight/parking --maxWorkers=1`. With a fresh build, run `npm run test:browser -- tests/flight-parking.spec.ts --workers=1`. The private mount checks desktop keyboard, 320 px touch emulation and a WebGL failure. Check devices, visibility, cockpit access, radio wording and aircraft applicability with qualified reviewers before expanding scope.

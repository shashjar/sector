# The Local flight learning loop

All flights use fictional Trainer A at Alder Bend. This [gated exercise](../../../../tests/flight-learn.spec.ts) accepts typed calls. Optional coaching, control assistance and pace are separate choices. None authorizes flight or assesses proficiency.

## Choose a useful starting point

- **Cold cockpit** lets the pilot interrupt the starter study. A disputed prestart item still prevents engine start. **Use running trainer** loads a separate example explicitly.
- **West ramp** starts with a running engine, with an optional taxi amendment. **Bravo example** supplies the taxi, run-up and earlier exchanges through 07:50.20. The pilot must continue to Tower and choose the transmitter.
- **Cruise example** also supplies departure and climb. The [preparation](cruise.ts) advances the same airplane, weather, traffic, fuel and receiver model to 14:40.35. It starts paused with no supplied return plan or sighting. Compare the resulting state against the [independent checks](cruise.test.ts).

**Independent** keeps the coach quiet. With **Guided**, open **Guide** to pause and consider a question when workload allows. Try **Later**, revisit the cue and answer in your own words. The response goes to review only. A hint and a worked example need separate requests. A quiet guide leaves the controls and pending calls alone.

## Use the same clock

The seated 3D cockpit starts at normal speed. **Pace** can slow the whole exercise to half speed or switch to **Text steps**. The latter needs no WebGL. Reorient using the outside description and panel readings. Choose a direction and magnification for each glance. The view describes only visible cues and cannot verify an identification or physical reach.

Use **Resume** to enable actions. A submitted action takes one 50 ms step. For a sustained input set **Hold** and press once. Release takes one additional step. Set **Step length** and choose **Advance** to let a transmission finish or travel deliberately. **End step** interrupts an advance. Changing pace pauses, releasing held inputs. COM routing, drafts, aircraft state and the remaining radio turn stay with the session. Return to the cockpit to select a fresh view.

## Review what reached the seat

**Stop** opens the attempt. Replay includes the phase, selected readings, assistance and received words. Each received fragment keeps its own timestamp within the sampled panel interval. **Key moments** prioritizes a new controller call when ATIS ends in the same interval. Repeated unchanged ATIS loops stay readable in the samples. The [receipt tests](receipts.test.ts) cover a Ground call ending at 00:45.05, ATIS at 00:45.20 and a panel sampled at 00:45.70. Playback steps through samples every 1.5 seconds. Gaps vary.

Explain your decision before opening the flight record. Compare armed assistance with observed control, earlier exchanges, coaching and the limits of the selected representation. A received call cannot establish comprehension. A stepped run cannot establish real-time handling. Exact positions in the review never supply a live traffic identification.

**Practice from** starts a branch at the offered point. **Try again** starts from the chosen entry. The first attempt and up to four recent comparisons remain in memory. **Return to original** continues from the original voluntary stop in a fresh try. Terminal conflicts stay closed. Replay is bounded to 720 samples per attempt, with omissions disclosed. A restart or exit clears the session. No microphone, persistent study history or permission prompt is required.

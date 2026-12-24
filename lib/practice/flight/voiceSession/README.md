# Silent voice rehearsal · SEC-080

Alder Bend and Trainer A are fictional. The standard Local flight is captioned and typed. It supplies no voice adapter. Only [the isolated test entry](../../../../tests/flight-fixture/voice.tsx) mounts `FlightVoice` and supplies the mandatory synthetic rig. It cannot prompt for permission, record or generate sound. The rig uses plain events and a disposable placeholder for a private take. There is no browser device fallback, URL switch, recognition, provider, file, storage or network path. `confirmedTranscript` must be null. The [transcript study](../../../../docs/experiments/flight-offline-speech.md) does not enable recognition.

## What counts

- The existing room alone owns the clock, commands and radio. Its read-only adapter observes committed ticks. The host closes each interval on pause, editing, interruption, branch or exit. A second lifetime requires a visible Radio pane and ends on blur, hiding or unmount. Listening needs a deliberate choice for each interval. A new listener receives only later calls. In Text steps, opening Radio or resuming checks the current receiver and occupied channels without advancing time. A previous receipt cannot trigger playback.
- A single fully heard Ground or Tower delivery can supply a cue on its final tick. The [allowlist](../controllerSpeech/index.ts) checks exact words, service, channel and the current order. A repeat needs another genuine receipt. Taxi-back also checks the stopped phase, exit, script and transmission ID. ATIS, traffic, unsupported wording, fragments, blocked calls and competing controllers stay caption-only. The original receiver owns all captions.
- A tune or path loss, mute or power loss clears pending and saved takes and cancels listening. An audible Ground or Tower carrier on either receiver interrupts private practice and competing speech immediately. The selected transmit channel is also protected. A separate monitored ATIS loop leaves practice available. A withdrawal stops the obsolete line before its replacement arrives. Playback starts within two seconds and ends within twenty or the listener falls back to text. There is no delayed catch-up.
- Private reply needs consent for one take plus a separate deliberate press. Without consent the hold is silent practice. No audio, handles or text enter the lesson. Neither playback nor a confirmation click can satisfy a readback. Only **Send and resume** submits the pilot's typed words. The normal draft and interruption rules apply.

## Reproduce

Run `npm test -- lib/practice/flight/voiceSession lib/practice/flight/homePhase/continuity.test.ts` and `npx playwright test tests/flight-voice.spec.ts --workers=1` with local dependencies and the Practice build. The private fixture uses the existing browser isolation guard. No real devices are needed.

The [continuity test](../homePhase/continuity.test.ts) retains its original independent authority, motion, pilot history, timing and parking checks. Its test-only T20 substitution exercises the starter model at the withheld gate. The real cold exercise still withholds engine start. The observer probe deliberately re-enables listening after a receiver change.

| Committed trace | Expected synthetic lines |
| --- | --- |
| G1 to Echo, 37,393 ticks | Seven. Taxi, hold, line up and wait, takeoff, landing, handoff and taxi back via Echo. |
| Amended route to Delta, 56,856 ticks | Ten. Also the fresh G2 repeat, G3 and “continue.” The pilot initiates the go-around. An outstanding synthetic permission request is revoked at tick 40,923. No Tower go-around is invented. |
| Separate fork during each Tower handoff | Hold the spoken handoff after receipt and change the active COM path. Exactly one cancellation. A late callback leaves the controller turn intact and no taxi instruction issued. |
| Separate fork from each Foxtrot stop | An incorrect route prompts verification. A repeat asks for the remaining route. The old Delta or Echo instruction cannot answer it. Playback grants no readback. |

In Chromium, desktop keyboard and 320 × 700 touch both finish the scripted repair at 01:23. The taxi request receives G1. An omitted hold draws a text-only correction. Only the typed repair advances to the other aircraft’s 743KT call. Exactly one synthetic controller line, even after replaying the Ground caption. The phone variant also plays a private take. Neither action creates a radio transmission.

The [browser checks](../../../../tests/flight-voice.spec.ts) also cover retuning during Tower playback, a stalled line, denied permission, hidden panes, steering, pause, exit and draft retention. Releasing Space or lifting a finger after a failed Stop gesture cannot start a listener. Instructor review of phrase coverage, intelligibility and workload remains open. Real microphone permissions, device interruption behavior, speech timing, speaker isolation and human comprehension are untested. This bench is no evidence of physical or accessibility-device performance.

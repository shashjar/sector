# Local controller voice

**Private simulation · Alder Bend 1 · Instructor listening review pending.**
The [mock radio](../../../../tests/flight-fixture/controller-voice.tsx) exercises the adapter in isolation. No route enables playback. Ground and Tower are separate scripted samples. Their sequence gives no taxi, landing or departure authority.

## Host contract

1. Keep the original [receiver captions](../airtime.ts) in the seat independently. Show the station and channel for an identified full call. Keep interruption notices and partial words exactly as received. A shared gap does not identify a caller.
2. Call `useControllerVoice().enable(air, running.signal)` only on explicit activation during a running interval. Label the control **Enable local voice**. Display the returned status beside the original caption. The host owns the running interval and aborts it on pause, restart, practice fork or exit. Provide a separate stop button. Hiding the page, losing focus or leaving disables playback. Activation starts **after** the current tick.
3. In the radio host, call `update(output, com, currentOrder)` for every committed [airtime step](../airtime.ts), after processing withdrawals and delivery. Apply retunes immediately with the current step and new COM state. Never send an uncommitted frame or a saved history to playback. Keep this binding out of reducers, checkpoints, seat snapshots and review. Keep pending orders, drafts and delivery internals out of the voice controls.
4. For Ground or departure use the current revision from the issuing controller. For an arrival use its current `{ script, id }` with the original issue ID, including on a repeat. Pass `null` when withdrawn, unsupported or uncertain. A scheduled change stops the old order even before a replacement is heard. The host chooses one active service. Other monitored traffic, ATIS and unlisted instructions remain in text.
5. Never infer receipt or comprehension from playback status. Earlier captions remain readable as assisted history. Only a fresh, completely delivered transmission can speak again. A new pilot request for a repeat still goes through the radio and controller.

The [allowlist](index.ts) pins the exact words independently of the [Ground](../ground.ts), [departure](../departureRadio.ts) and [arrival](../arrivalRadio.ts) scripts. Changing a callsign, runway, side, verb, channel, punctuation or transmission identity can withhold playback. The device receives words constructed from the approved constants alone. Pilot text, recognition, stored data and pending turns have no synthesis path.

## Mock checks

Use `npm test -- lib/practice/flight/controllerSpeech lib/practice/flight/airtime --maxWorkers=1`. With a fresh build use `npm run test:browser -- tests/flight-controller-voice.spec.ts --workers=1`. The private mount requires [the fake device](../../../../tests/practiceVoice.ts), blocks outside requests and forbids capture and storage. Try **Next call** twice on Ground, then **Earlier captions**. Select COM 2 for the independent Tower handoff. Try **Clipped call**, **Pause**, **Resume** and **Exit**.

The browser must report a local English voice and retain that exact selection. An empty voice list can load asynchronously. Discovery and queuing share one 2 s start budget. A started utterance has a 20 s completion budget. There is no backlog or remote retry. No code can independently attest a browser's local-service claim or pronunciation. The mock exercises callback timing and data boundaries only.

**One speech producer per window.** Browser cancellation clears the entire speech queue. The adapter declines a busy queue, never cancels a rejected submission and relinquishes ownership on end or error. If another producer joins after acceptance, interrupting Sector’s pending or playing call can also cancel that producer. A browser offers no per-utterance cancellation. Keep other speech off this queue for the whole interval. The [device tests](device.test.ts) also exercise lost membership, a changed locale and a dropped voice at delayed start with no list event. A detected mismatch stops playback. A late browser notification cannot guarantee silence before detection.

The [Chromium probe](../../../../tests/flight-controller-voice.spec.ts) uses virtual milliseconds. In one trace the list was empty at receipt of G1. G2 replaced it at 1450 ms. The list arrived 700 ms into G2. Only the new hold was submitted. It was still queued at 1999 ms after G2 and cancelled at 2000 ms. In a second trace G1 started at 750 ms and stopped on replacement at 1700 ms. Saved start, end and error callbacks for G1 left the new call untouched. Its missing end event caused cancellation 20 s after its own start. These timings describe the fake device only.

## Pending pronunciation review

Use the [script scope](../../../../docs/product/radio.md) and [local speech decision](../../../../docs/decisions/011-radio-practice.md). A qualified reviewer still needs to check each supported device and English voice before any release.

- [ ] Hear the complete aircraft type and **seven tree four Kilo Tango** in that order. Distinguish it from **seven four tree**. Keep the written `Skyhawk 734KT` unchanged.
- [ ] Hear **two seven** and **one eight** as individual digits. Check the separate crossing, taxiway and hold terms, including the amended stop. Check that cancellation, go-around and “continue” cannot sound like approval.
- [ ] Verify all runway sides stay withheld. Alder Bend has no parallel-runway designator. Any future left, right or center script needs a separate identifier, side-specific caption and independent listening check.
- [ ] Hear **contact Ground one two one point seven zero zero** with the station, decimal point and both trailing zeros intact. A handoff makes no automatic tuning change.
- [ ] Check clipped, slow and interrupted samples beside the original text. No old order should restart, no missing word should be filled and no voice should mask the next caption.

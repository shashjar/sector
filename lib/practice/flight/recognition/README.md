# Reviewing one fictional take

SEC-079 · Private exercise · [Decision and stop rules](../../../../docs/experiments/flight-offline-speech.md)

**No recognizer is approved.** Without an injected test double the only choices are private replay, discard and typing. The positive fixture requires a process-local symbol, an exact synthetic profile and an unexpired approval. The limits describe test inputs. No model, media or performance measurement is involved.

## Ownership

- Create one `reviewTake` for a completed, consented take of at most 20 seconds. Supply the original context and a getter for the latest one. Keep stable object identities for the pending turn, receipt and take. Abort the lifetime before a retune, permission loss, supersession, pause, retry, unmount or exit, even if the pilot returns to an identical display.
- **Draft this take** consents to a single request. The stub receives only an opaque ID, an abort signal and a reply function. **Replay take** stays separate. The [private fixture](../../../../tests/flight-fixture/transcript-draft.tsx) represents playback with a caption and cancellable timer.
- Preserve the raw proposal and edit independently. An uncertainty mark points to the original words. The editor may refuse to stage if the pilot has already typed. **Confirm draft** moves only the visible words into an empty editor. The host must still revalidate before a separate deliberate submission. There is no submission path in this fixture.

## Reproduce

Run `npm test -- lib/practice/flight/recognition`. Against a local production build, run `npm run test:browser -- tests/flight-transcript-draft.spec.ts --workers=1`. Inspect the following traces.

| Disturbance | Expected result |
| --- | --- |
| Taxi reply drops the hold | Replay the fictional take, restore the stop, compare with the untouched omission and confirm once. The call stays unsent. |
| N743KT or 28 left | Preserve the proposed identifier or side. Only the pilot changes it. |
| Unknown support, noise or controller replay | No proposal. Preserve private replay and typing. |
| 1,999 ms vs 2,000 ms after request | Accept the first timely reply. At the deadline abort and release the job, including after device sleep. A duplicate cannot overwrite a 45-second edit. |
| Changed radio generation, new turn or focus loss | Discard the proposal, stop replay and release the take once. Ignore late results. |

Mocks cannot establish offline routing, rights, real-world cancellation, hardware latency, transcription accuracy or fairness across accents, devices and speech rates. See the separate evaluation and activation requirements in the decision.

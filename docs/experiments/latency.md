# When a listener sees the words

EXP-011 · SEC-018 · 24 December 2026 · Sector `37d868a` · Offline timing exercise. No recordings, model calls, spending or telemetry.

**Waiting for a transcription slot can dominate the delay.** Holding the target’s service times fixed, a synthetic backlog delayed both its first text and finished match by 4,000 ms. This demonstrates a mechanism. Its frequency in live use is unknown.

## Choose two endpoints

Start at the last above-threshold block of the call in local playback. Stop once at **first visible text** and separately at **visible final result**. A final result may preserve the original words after failed matching. Count verified matches separately. A card saying “Transcribing…” is still waiting.

| Stage | Boundary in Sector | Coverage of the speech benchmark |
| --- | --- | --- |
| Before the local call ends | [Receiver](../../components/scope/radio.ts) streams and decodes MP3. An empty playback schedule starts 750 ms ahead. Playback and capture share the graph. | Feed delay, buffering, device output and call duration unmeasured. The 750 ms lead does not recur on every clip. |
| Segmentation | [Worklet](../../public/worklets/segmenter.js) keeps up to 300 ms of earlier samples. It requires 250 ms of qualifying signal and usually closes after 350 ms of quiet, rounded up to a block. Disconnection can flush early. A 25 s cap can split a call. | Unmeasured. Pre-roll is already buffered. Never add it as waiting after the last word. |
| Prepare and wait | [Receipt](../../components/scope/useSegmenter.ts) sets `receivedAt` on main-thread delivery, checks noise, prepares a 16 kHz mono WAV for replay and freezes traffic. React commits the clip list. The [queue](../../components/scope/useTranscripts.ts) holds **two active slots** through matching, plus eight waiting. Overflow drops the oldest waiting work. | Unmeasured. `receivedAt` misses the quiet tail and message delay. Manual requests share slots but cannot queue. |
| Upload and recognize | Read the local object, POST to [transcribe](../../app/api/transcribe/route.ts), read and validate the body, call the SDK without hints, then return and parse text. | `speechMs` times the SDK operation, including Gateway transport and possible retry. Local read, browser upload, Sector route overhead and return are outside it. |
| Match | Nonempty text can publish immediately. [Matching](../../components/scope/groundTranscript.ts) needs compatible saved context. The [route](../../app/api/ground/route.ts) checks the request and field runways, builds the prompt, calls the SDK and verifies turns. The client resolves links against the original snapshot. | `groundMs` includes local request preparation, validation, prompt, SDK with possible retry and verification. Browser round trip and client resolution unmeasured. |
| Present | The [card](../../components/shell/TransmissionCard.tsx) can show raw words during matching. React may combine updates. A hidden, filtered or off-screen card may never be seen. | Neither publication nor paint is measured. |

The [runner](../../scripts/speech/compare.ts) records per-stage durations. [Evaluation](../../scripts/speech/evaluate.ts) takes the median and nearest-rank p95 **after** adding each clip’s speech and matching durations. Empty recognition contributes speech alone and no matching sample. Failed verification still consumes matching time. Missing rows invalidate a comparison.

The [103-clip follow-up](../../scripts/speech/follow-up.md#timing-and-cost) reused saved GPT-4o transcripts. With Haiku 5.5 the median sum was 1.68 s. Matching alone had median 1.01 s and p95 1.29 s. Subtraction cannot recover the median recognition time. Neither 1.68 s nor 1.29 s predicts a listener’s wait.

## Reconcile one backlog

Use a virtual clock in milliseconds. Call `createTranscriptQueue` with a capture-ordered list, enabled mode and matching fictional feed and snapshot. Add A–D one at a time with `sync`. Stub every fetch. Resolve each local read with an inert placeholder 10 ms after dispatch. Resolve recognition and matching at the times below, draining the promise queue before advancing. Return one valid fictional turn for each successful match.

| Clip | Added | Slot occupied | Raw result | Matching and outcome |
| --- | ---: | ---: | ---: | --- |
| A | 0 | [0, 7,000) | 4,500 | Done at 7,000. Its raw result keeps the slot occupied. |
| B | 1,000 | [1,000, 6,000) | Empty at 6,000 | No matching. C starts immediately. |
| C | 2,000 | [6,000, 7,200) | 6,500 | Done at 7,200. |
| D | 3,000 | [7,000, 7,500) | Late at 8,000 | Switch off at 7,500. Remains skipped, no matching. |

Pure silence never opens a clip. B models an eligible signal yielding **no words**. The four intervals sum to 13,700 slot-ms over just 7,500 ms of elapsed busy time. At most two overlap. The late reply consumes no further client slot. Upstream work may continue after cancellation.

**C by hand.** Assign the last signal block to 1,600. Assume 48 kHz and 128-frame blocks. Quiet takes 132 blocks, or 352 ms. Allow 18 ms for delivery and 30 for preparation and commit, reaching 2,000. Assume the following internal splits and a 20 ms presentation delay. Only the queue transitions were exercised.

- From 2,000 wait 4,000. Read locally for 10, upload for 75, validate for 15, recognize for 350 and return and parse for 50. Raw publishes at 6,500. First visible text at 6,520 gives **4,920 ms** after the last signal.
- Match from 6,500. Allow 100 outbound, 50 to prepare, 450 for the SDK, 50 to verify and 50 to return and resolve. Final publication at 7,200 and presentation at 7,220 give **5,620 ms**. The first 20 ms of presentation overlap matching.
- The analogous scorer input is 350 + (50 + 450 + 50) = **900 ms**. Adding that sum to the browser total would count it twice.

**Checked locally on Node 22.24.0.** In isolation C published at 2,500 and 3,200. Under the same presentation assumptions the waits fall to 920 and 1,620 ms. Cancelling matching in a separate run retained raw text and ignored the late link. The scorer returned 900 ms for the invented pair. All 38 mocked [queue](../../components/scope/useTranscripts.test.ts) and [matching](../../components/scope/groundTranscript.test.ts) checks passed.

## Next measurement, proposed only

Use an offline browser harness for at most 20 pairs or five minutes, whichever comes first. Alternate the order of the backlog and isolated cases. Inject an end-of-call marker 400 ms before adding C. Keep identical synthetic responses and a visible, unfiltered panel. Measure dispatch, publication and first frame opportunity with the expected text in view using one monotonic browser clock. Treat animation frames as a paint proxy. Do not subtract wall-clock receipt times from worklet or server clocks.

Keep only in-memory duration histograms and counts of completed, empty, cancelled, overflowed and unseen outcomes. No audio, words, identifiers, absolute times, storage or analytics. Discard at exit. Report denominators and p50/p95 separately by endpoint and condition. If visible delay barely changes after removing the queue, investigate rendering and visibility before proposing a concurrency change.

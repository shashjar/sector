# Decision review

In-memory review of a stopped Alder Bend attempt. In the gated flight preview choose **Review one decision** on a First call, Busy channel, Left seat or Ramp to hold summary. The paired examples remain private. No player, movement, retry, GPX, saved flight
or KSQL timeline. Desk examples use scripted pilot words. They are not assessments of hearing or
understanding. An instructor still needs to review the script and interpretation.

## Hand off a stopped attempt

- For First call, pass the current stopped `FlightReview<ContactSeat>` to `contactReview`.
  It joins the original journal, readback fields and event order. Issuance and receipt coincide
  only in this typed exercise. It has no path or microphone.
- For Busy channel or the moving Ground seat, use `groundReview(review, groundWords)` with the
  same revision of the Ground script. Only receiver captions supply heard words. The adapter
  keeps submitted pilot text, notes, recorded control requests, intervention requests, retained
  movement samples and the final speed when available. A request alone cannot prove execution.
  Some frames retain just their first input. The final panel cannot supply earlier indications.
- For a later phase, capture actual indicated values with the pilot cues, including power loss,
  at their original ticks. Pass those cues, a separate controller and outcome record, and the
  measured positions to `detach`. Use the correct phase script and source. Never map a Tower
  event to a Ground revision. Count omissions explicitly. Unsupported data yields no comparison.
- The [stopped-attempt dialog](../../../../app/practice/flight/review/StoppedAttempt.tsx) loads on demand. Closing discards reflections and restores focus on the original summary. A prepared retry starts separately.
- Supply the detached traces to [DecisionReview](../../../../app/practice/flight/review/DecisionReview.tsx)
  from a client host. Mount it for one fixed set of attempts. Remount when the set changes.
  Bind `dismiss` only to releasing the review and unmounting it. Do not pass the session or
  bind dismissal to a flight command. Preserve separate history for each attempt.

Each point is one pilot-observable tick. The native slider steps by point, not elapsed distance.
Times are minutes and seconds from the session clock. Private-only events add no slider markers.
Each reflection belongs to its own point. Hiding or moving away removes comparison content.

## Check the examples

Run `npm run test:browser -- tests/flight-review.spec.ts`. The [isolated fixture](../../../../tests/flight-fixture/review.tsx)
builds examples once before mounting. The normal and cut-short exchanges differ after point five.
The two taxi excerpts begin after the original crossing and use the first [Charlie trigger](../../../../docs/product/flight/field.md)
at 100 m east. The modeled crew manages speed. Pilot readbacks are typed, with no voice duration.

| Session time | Evidence |
| --- | --- |
| 3:00.05 | Ground replaces the route. The turn starts 180 m ahead of the initial seat. |
| 3:06.40 | The receiver finishes 16 words at eight ticks per word. Alpha B loses both mentions of Charlie. |
| 3:06.45 → 3:08.90 | In B, the pilot note says Bravo. Braking from 4 m/s at 1.6 m/s² takes 5 m and 50 ticks. The aircraft stops at 130.6 m east. The instruction remains unresolved. |
| 3:31.25 → 3:53.60 | In A, the readback matched. The pilot chooses straight ahead at 225 m east. The tail must pass the far edge of Charlie at 308 m before the deviation can be established. The seat first exceeds 314.2 m at 314.4 m. |

Positions are discrete samples. The dashed turn illustrates the issued instruction. The background
pavement is schematic. Text-only review retains the same ordered records and coordinates.

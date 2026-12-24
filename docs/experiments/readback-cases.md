# What did the student actually read back?

SEC-013 · 24 December 2026 · Baseline `e5800cb` · Synthetic text only

**Compare each action with its object in the current addressed instruction.** A pilot who says “right heading 080” has repeated the number in “left heading 080” and reversed the turn. Keep those two observations distinct. A likely pair of recordings can be useful to replay even when the pilot and controller disagree.

## What the existing checks establish

The [four drills](../../lib/practice/readback.ts) compare complete fields against listed forms after folding case and whitespace. A local check of every script and alternative gave 43/43 matches across 14 fields. All 14 blanks were missing. Appending each of `?`, ` or another`, ` cancel` and ` say again` separately to each form sent 172/172 to Review. Review includes unlisted wording as well as contradictions.

Could the [listening pair finder](../../components/shell/readbacks.ts) stand in for a complete comparison? Reject that idea if any contradictory response still pairs. [Numeric verification](../../app/api/ground/instructions.ts) checks individual proposed values against nearby words. [Quote verification](../../app/api/ground/verify.ts) checks identities and runway designators separately. Pairing then checks adjacent, eligible clips with the same aircraft, matching structured values and, for certain runway instructions, repeated action words. The [dialog](../../components/shell/ReadbackButton.tsx) says “Likely pair” and offers both recordings.

These are **observed pairings** and the **desired feedback for a separate simulation**. Each row starts fresh. Split the vector drill into two instructions to isolate each action.

| Controller and aircraft | Pilot words | Paired | What the exercise should distinguish |
| --- | --- | --- | --- |
| N246SP · hold short runway 28R | holding short runway 28R | Yes | Equivalent hold, number and side |
| Same | holding short runway 28L | No | Hold and number agree, side conflicts |
| N264SP · turn left heading 080 | left heading 080 | Yes | Left and 080 agree |
| Same | right heading 080 | Yes | Opposite turn, heading agrees |
| Same | left heading 008 | No | Turn agrees, heading conflicts |
| N264SP · climb and maintain 4000 | climb and maintain 4000 | Yes | Climb and 4,000 ft agree |
| Same | descend and maintain 4000 | Yes | Opposite vertical action, altitude agrees |
| N628KA · contact Birch Tower 118.65 | contact Birch Tower 118.650 | Yes | Same action, station and channel in MHz |
| Same | monitor Birch Tower 118.65 | Yes | Monitor differs from contact |
| Same | contact Birch Ground 118.65 | Yes | Station conflicts even with the same channel |
| N426SP · squawk 0462 | squawking 0462 | Yes | All four digits agree |
| Same | squawking 0462? | No | Question, withhold acknowledgment |
| Same | squawking 462 | No | Incomplete code, never supply the zero |

All five agreements paired. Of eight controls, four paired despite a conflict and four were withheld. Treating every pair as agreement would falsely accept four controls. No exclusions. These hand-selected contrasts test a design assumption. They cannot estimate a field error rate, recognition quality or pilot performance. Leave live checks unchanged.

### Reproduce the comparison

Run `npm test -- lib/practice/readback.test.ts components/shell/readbacks.test.ts app/api/ground/instructions.test.ts app/api/ground/route.test.ts`. At baseline, 189 tests passed with Node 22.24.0 and Vitest 4.1.12. The additional probes above used local functions directly, with no microphone, provider requests or spending.

1. Loop over each detail, its script and alternatives with `compareDetail`, varying only the suffix as above. Test one whitespace-only copy per detail.
2. For each pair use the [two clip timings](../../components/shell/readbacks.test.ts) and a single synthetic aircraft candidate with the indicated registration. Supply runway ends 28R and 28L. Prefix the controller words with the registration and a comma. Append a comma and the registration to the reply. Use one space after each comma.
3. Call `verifyTransmissions` per clip with one proposal, verbatim quotes, confidence 0.98 and the indicated speaker. Use controller types `hold_short`, `heading`, `altitude`, `frequency_change` or `squawk`, and `readback` for the aircraft. Populate only the spoken field and any runway quote. Use heading values 80 or 8, frequency 118.65, and string code "0462" even for the clipped control to test improper completion.
4. Give both results the same candidate aircraft ID. Keep the raw text intact in two completed entries. A single pair populates both keys in `readbackPairs`. This isolates the comparison from candidate selection and model quality.

## Compare the original turn words

In [the listening dialog](../../components/shell/ReadbackButton.tsx), try saying a readback before choosing **Reveal pilot reply**. If both original transcripts have a complete identifier, a single explicit turn and the same verified three-digit heading, opposite directions are now underlined. Listen to the controller and the pilot separately. Either transcript may be mistaken.

[Replay checks](../../tests/readbacks.spec.ts) exercise keyboard and phone interactions with synthetic clips. The [pair tests](../../components/shell/readbacks.test.ts) include a short identifier, two possible directions, a second heading, noise and uncertainty. These still withhold the cue. Pairing rules, audio and original wording are unchanged. An unmarked pair leaves agreement unresolved.

## Cases for SEC-041 and SEC-043

Parse before comparing. Keep each original turn, the exact words supporting each field and the order of actions. Bind conclusions to the aircraft, station, scenario branch and instruction revision. A **missing** field has no evidence. A **conflict** has clear contrary evidence. **Uncertain** means the words or their interpretation remain unresolved. A question, “unable” or “stand by” deserves its own response. None acknowledges the instruction. Retain the fields that agree through a repair of the same instruction. Never infer an omitted restriction, grant permission or move the airplane from pilot words.

| Reference | Input or variation | Expected evidence and recovery |
| --- | --- | --- |
| Birch Ground, N246SP | “Holding short of runway two eight right, Cessna two four six Sierra Papa” | Full identity, hold and 28R agree. Substituting N264SP identifies a different aircraft. “6SP” alone leaves identity unresolved. |
| Same | “Runway 28R, N246SP” | Runway agrees. Hold missing. Ask for the action. With “hold short runway 28” ask for the missing side instead. |
| Same | “Hold short 28L, correction 28R, N246SP” | Retain both spans. Only the explicit, unambiguous replacement resolves the side. “28L or 28R” stays uncertain. |
| Same | “We'll stay this side, N246SP” | Unlisted paraphrase. Ask for clarification without marking a wrong action. |
| Birch Departure, N264SP | “Left heading zero eight zero, climb and maintain four thousand, N264SP” | Left, 080, climb and 4,000 ft agree. Treat “80” as incomplete in the three-digit exercise. “5,000” conflicts. A rate in ft/min supplies no altitude. |
| Birch Approach, N628KA | “Contact Birch Tower one one eight point six fife, N628KA” | Same 118.650 MHz. 118.675 conflicts. “11865” lacks a decimal and cannot be repaired by guessing. |
| Lake Center, N426SP | “Squawk zero four six two, N426SP” | Code 0462 agrees. 0264 conflicts. “0462 or 0264” is unresolved. |

### Hold the words fixed and change only the instruction

Use the [West ramp exercise](../product/chair-flight.md#prove-the-conversation-first) on fictional Alder Bend Ground, 121.700 MHz. Address N734KT. G1 uses Alpha, crosses 18 on Alpha, continues to Bravo and holds short of 27. Before 18, G2 replaces this route with Alpha only to a hold short of 18. These are authored test conditions, subject to instructor review.

Compare this identical response by hand against each case before running a parser.

> Runway 27 via Alpha, cross runway 18 at Alpha, Bravo, hold short of runway 27, N734KT.

1. **G1 received.** “N734KT” identifies the speaker. “Cross runway 18 at Alpha” binds only to 18. “Bravo” follows the crossing. “Hold short of runway 27” supplies the stop. All agree. Omitting that final restriction leaves a missing hold even though 27 occurs at the beginning. Ask for the stopping point. “Hold short of runway 27, N734KT” supplies that detail on the same open request. Retain the first attempt.
2. **G2 received.** Identity and initial Alpha still agree. “Cross runway 18” conflicts with the new hold. Bravo and the old stop belong to the retired route. Ask the pilot to confirm the revised restriction. “Alpha, hold short of runway 18, N734KT” resolves it. Further movement beyond 18 would require fresh explicit authority.
3. **G2 issued, action blocked.** The controller replaced G1. The pilot only received a fragment. Suspend disputed progress, keep the reply and offer clarification. Withhold judgment about the pilot's understanding. Expose no unheard words in captions or hints. Distinguish the two versions in review.

Cancel G1 instead of issuing G2 and repeat the reply. There is no current crossing to acknowledge. Neither replay nor a stale submission restores G1. Change the speaker to N743KT on any run and leave N734KT's turn open.

**Ask an instructor** which restrictions should be repeated after a correction, when a shorter identifier would be unambiguous and how to distinguish a position report from a readback. Keep the original attempt available before showing examples. These cases define the limits of a scripted comparison and confer no flight credit.

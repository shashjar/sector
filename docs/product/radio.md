# Call Ground from West ramp

**SEC-012 · Conversation design · Simulation · Fictional field**

Alder Bend Ground, 121.700 MHz. The student is parked at West ramp in Skyhawk N734KT. COM 1 is already selected for transmit and receive. Ask for taxi in your own words. Find out which part Ground still needs. No tuning, aircraft motion or voice in this first drill.

Keep the [ATIS self-check](../../app/practice/atis/Review.tsx) order of **Your first call** before **One way to say it**. Keep the [readback drill](../../app/practice/readback/ReadbackDrill.tsx) distinction between a detail and an entire reply. Here the student’s submitted words determine the next turn. Leave Juniper, Birch and their practice history in their own drills.

## One turn at a time

```text
Idle → Your call → Responding (paused)
                      │ Send and resume
                      ▼
                  Listening ── detail missing → Clarification → Responding
                      ├─ received instruction → Your call → Responding
                      ├─ other addressee → Keep listening
                      ├─ exchange resolved → Review or try again
                      ├─ device audio blocked → Continue in text
                      └─ channel overlap → Transmission blocked → Wait or ask again

Any turn → Pause → Inspect pending call → Resume deliberately
Any turn → Retune → Listen on the new channel · later drill only
Any turn → Stop → Review → Try again or exit
Any turn → All practice → Stay paused or discard and exit
```

**Simulation · Fictional field**, aircraft, station, active frequency, transmitter and channel activity stay in view. Put the last received words above a blank draft. **Your call** freezes airtime and the scene. **Cancel** closes the editor while paused. **Discard and resume** runs time without sending. **Send and resume** queues one nonempty submission on the next [session step](flight/contracts.md). Hiding the tab or losing focus releases held inputs. Show the pending turn and any draft before resuming.

### The same student, two openings

| Pilot | What comes back | Why |
| --- | --- | --- |
| “Alder Bend Ground, Skyhawk 734KT, request taxi.” | “Skyhawk 734KT, say position.” | An omitted position stays missing. The controller cannot use the label on screen. |
| “West ramp, Skyhawk 734KT.” | **G1** · “Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.” | This completes the open request. |
| “Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.” | “Skyhawk 734KT, read back hold short instruction.” | The route and crossing are present. Naming 27 alone leaves the hold unresolved. |
| “Hold short of Runway 27, Skyhawk 734KT.” | **Matches this script · Still parked** | Keep both replies against G1. No new authority or movement. |

On retry, open with “Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi.” Expect G1 directly. “Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short of Runway 27, Skyhawk 734KT” resolves the same fields in one turn.

**Repair** keeps the conversation open. Ask about the disputed detail. For an unfamiliar location, ask the pilot to clarify it. Never fill it from the script. Preserve uncertain words without grading them. “Stand by” leaves a turn pending. “Unable” opens a discussion of intentions. Neither counts as acknowledgment. **Try again** restores the paused West ramp start in a separate attempt, retaining the earlier turns for review. No hints, drafts, late replies or pending assignments carry over. Focus the new orientation.

## Pressure tests for the longer drill

1. **Another aircraft.** Substitute N743KT in the opening. No position prompt or instruction for N734KT. If a transmission addresses 743KT, show that identifier unchanged. Responding to it cannot settle the student’s turn. A clipped “KT” leaves identity unresolved. Allow a request to verify the addressee.
2. **The stop changes.** Before 18, Ground replaces G1 with **G2** · “Skyhawk 734KT, amended taxi instructions, taxi via Alpha, hold short of Runway 18.” The complete G1 answer above now conflicts. Retire the crossing and onward route even if the old reply arrives on the same tick. After G2 delivery and the stale reply, Ground corrects the conflict. “Skyhawk 734KT, negative, hold short of Runway 18 on Alpha.” The pilot can acknowledge G2 with “Alpha, hold short of Runway 18, Skyhawk 734KT.” Only a fresh explicit crossing and onward instruction can continue the route.
3. **The change is lost.** With G2 fully blocked, show **Transmission blocked** and suspend disputed progress. Preserve any fragment actually received if partially blocked. No leaked words in captions, accessible names or playback. **Replay** repeats only received material and changes nothing. “Alder Bend Ground, Skyhawk 734KT, say again” requests a new addressed transmission of the current instruction. Only after its delivery can a fresh reply resolve G2. Review the original gap separately.
4. **Wrong radio.** Use the [trainer’s routing](../../lib/practice/avionics.ts). Monitoring Ground on COM 1 while transmitting on COM 2 on another channel earns no Ground reply. Editing standby changes neither path. Next, select COM 1, call again and swap away from Ground before the response, with no other receiver monitoring it. Stay away through the response. Swapping back cannot deliver the missed words. Ignore delayed callbacks from the previous tuning. Keep the submitted call, any issued restriction and notes. Recheck transmitter and frequency, then call again. Never send a previous draft automatically.

## Acceptance checks and limits

- **SEC-044** joins the gated SEC-040 room to SEC-041–043 interpretation, issuance and repair using SEC-013 cases. Replay both openings, the wrong identifier and an unfamiliar repair. Check exact words, current revision and pending fields. At 320 px and desktop, use touch and keyboard to cancel, resume, review and retry. Announce each reply once. Hide model answers until after an attempt. Ask “Which words changed where you’d stop?” before comparison.
- **SEC-067** adds SEC-045 tuning, SEC-046 broadcast and amendment, and SEC-049 airtime. Run the four pressure tests with captions alone. Reject stale work by run, branch, turn and receiver. In review distinguish issued, received, submitted and unresolved evidence.
- **Isolation.** Explain receiver shutdown before entry. [Muting live output](../providers.md) can leave capture running. Keep live audio, matching and the [reply recorder](../../components/shell/ReplyRecorder.tsx) outside this session. Test with storage and external access denied. No microphone request, API, inference, analytics, URL data or logged answers. Exit clears private turns, queued work and playback. Back and Forward cannot start listening.
- **Optional speech.** Follow [local playback](../../components/practice/usePracticeVoice.ts) in SEC-075. Speak only eligible fixed script phrases after opt-in. Missing voice, failure or timeout leaves received text intact. Stop on pause, interruption, retune or exit. A late callback cannot change the conversation. SEC-076 private replay and SEC-077 recognition research are separate. [Recognition](flight-queue.md#make-voice-optional) remains disabled. Only deliberately submitted text enters this exchange. Keep student words out of synthesis.

All calls are fictional drafts. The [existing references](taxi.md#release-checks) and readback drill cite FAA AIM Change 3, July 9, 2026, §4-2 for radio procedures, §4-3-18 for taxi and §4-4-7 for readbacks. Recheck applicable editions, wording and corrections with an instructor before release. No operational clearance or proficiency assessment.

## What the typed radio hears

[SEC-041](../../lib/practice/flight/calls.ts) reads one submitted turn of up to 1,000 UTF-16 code units. Each field and uncertainty points back into the original text. The exercise passes the speaker role separately. The grammar has no expected answer. These examples cover the fictional ground exchange and the [four short exercises](../../lib/practice/readback.ts).

| Detail | Words heard | Interpretation | Leave unresolved |
| --- | --- | --- | --- |
| Runway and side | Hold short of two eight right | Hold short 28R | 28L or 28R, two eight Romeo |
| Taxiway | Via Alpha and Bravo | A then B | Via Alpha or Bravo |
| Heading | Right heading zero eight zero | Right, 080° | Heading 80 |
| Altitude | Climb and maintain four thousand | Climb, 4,000 ft | Maintain 180, climb 4000 ft/min |
| Frequency | Contact Birch Tower one one eight point six fife | Contact Birch Tower, 118.650 MHz | Contact Tower 11865 |
| Transponder | Squawk zero four six two | Code 0462 | Squawk 462 |
| ATIS | Information Echo | E | Information Echo or Foxtrot |

With “hold short 28L, correction 28R”, keep the original field marked superseded. A new verb such as “taxi to” cannot inherit a crossing. Inspect **all** issues, the speaker, addressee, channel and intent before comparing the remaining fields against the current delivered revision. A partial identifier, an unexpected place, a question or an inability cannot acknowledge an instruction. A missing position can invite “say position.” A place the parser does not recognize needs clarification.

Only the three-digit, two-letter fictional registrations are in scope. A successful parse alone cannot change simulated authority or establish correct phraseology. Preserve unsupported wording for the learner to inspect. Keep live transcript matching separate.

## Compare a reply with the received instruction

[SEC-043](../../lib/practice/flight/readback.ts) checks only the current addressed Ground instruction on the transmitting channel. These turns start with G1 fully received on 121.700 MHz. The aircraft remains parked.

| Pilot | Ground or review |
| --- | --- |
| Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT. | “Skyhawk 734KT, read back hold short instruction.” The missing stop stays visible in the first attempt. |
| Hold short of Runway 27, Skyhawk 734KT. | The second attempt supplies the missing action and runway. Record acknowledgment of G1. No new instruction. |

Try the same instruction again from the beginning. Each example is independent.

- **Self-correction.** “Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short 26, correction 27, N734KT.” Preserve the 26 and 27 in the record, compare only the corrected stop and acknowledge G1.
- **Uncertain wording.** Repeat the first line of the table. After the prompt try “We’ll stay this side, N734KT.” Ground answers “Skyhawk 734KT, say again.” Leave the stop unresolved. The script cannot tell what the pilot intended.
- **Refusal.** After the first line, send “Ground, unable.” Ground asks for full identification. The script now needs a fresh readback. Giving just the hold and callsign leaves the departure runway, route and crossing unresolved. The comparison shows the intervening call separately. An explicit call from another aircraft leaves the original exchange alone.
- **Opposite action.** After the first line, send “Correction, hold short of Runway 18 at Alpha, Skyhawk 734KT.” Now say the second line. The stop at 27 is clear, but the action at 18 is in doubt. In this script, “Cross 18 on Alpha, Skyhawk 734KT” resolves the dispute. The airplane stays parked.

At Alder Bend, Runways 18 and 36 share one strip. The same holds for 09 and 27. A stop at either end puts a prior crossing of the same strip in doubt. The reverse also applies. If the new action names an unrecognizable runway, the script asks again. Only the issued designator satisfies the readback. These checks use [the fictional field](flight/field.md) and apply to the amended stops too.

The comparison accepts the crossing between Alpha and Bravo or a list of the two taxiways followed by the crossing. Saying “Bravo **then** cross 18” puts the turn before the crossing and prompts a route check. A change to the issued instruction invalidates earlier progress. The session must also reject late drafts from a previous turn or retry.

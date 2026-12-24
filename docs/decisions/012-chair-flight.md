# Keep simulated movement and radio evidence on one clock

**Clock implemented · December 24, 2026 · SEC-033 and SEC-037** · [Worked cases and interfaces](../product/flight/contracts.md) · No change to current practice

## Why this matters

A learner reads back the original taxi instruction while a replacement is blocked. The airplane is approaching a runway. Which words reached the pilot? Which restriction applies to the scenario? Where was the airplane when it changed? Replaying a message or redrawing a view must never answer those questions differently.

The [KSQL lesson](../../lib/practice/lesson.ts) supplies independent prompts. The [taxi comparator](../../lib/practice/taxi/index.ts) compares one schematic route. [Typed readbacks](../../lib/practice/readback.ts) check selected fields. Each is useful alone. None establishes a shared history of movement and communications. [Practice isolation](007-practice.md), [local recording](008-recordings.md) and [scripted speech](011-radio-practice.md) remain the starting constraints.

## Choice

Use one deterministic lesson clock and a bounded, in-memory history of ordered events. Separate controller intent, addressed issuance, channel delivery, learner understanding as evidenced by a reply, actual motion and assistance. A readback can supply evidence of what was said. It cannot prove comprehension or move the aircraft. A renderer, a playback callback and an optional speech recognizer cannot grant permission. Preserve uncertainty when evidence conflicts.

Start with authored scenarios and bounded dialogue. Reserve the controller role for explicit, reviewable scenario transitions. A retry restores a coherent checkpoint and opens a separate attempt. The learner can compare both until dismissal or an explained history limit. Keep this independent of personal records, live monitoring and external inference.

## Alternatives and costs

- A linear prompt sequence is inexpensive and still suits independent study. It loses the order of a cancellation, a transmission and a boundary crossing.
- Separate timers for animation, audio and traffic simplify prototypes. They can drift during pauses or device stalls, making a debrief impossible to reproduce.
- Unrestricted generated replies offer variety but can introduce plausible new permissions and unexplained variation. Authored turns require more editorial work and an explicit response when wording falls outside reviewed cases.

One shared timeline requires decisions about simultaneous events, units, invalid state, retention limits and handoffs. Test the idea first on paper with the parked exchange and a disputed crossing. The [verification plan](../product/flight-verification.md) lists independent checks.

Revisit if teams cannot reproduce the same histories, if a bounded script cannot handle the intended conversations, or if the model prevents accessible pause and retry on modest devices. Document any change in authority, data flow or release scope separately.

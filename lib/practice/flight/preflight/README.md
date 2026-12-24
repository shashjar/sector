# West ramp · Before start

W1 is an original, private decision exercise at the fictional Alder Bend field. Its training office notices and wheel records exist only here. No real notices, aircraft records, dispatch data or personal plans enter the exercise. The left wheel reuses Sector’s illustrated walkaround station. Compare a location only after the decision. Neither the drawing nor the pilot’s observation can identify a fault.

## Use in a lesson

The brief keeps **Simulation** and the registration outside its scrolling content. Keep that marker visible in the host when moving to the cold cockpit or opening an editor.

The written wheel description lets a learner report what the illustration depicts. It cannot test visual detection or location. A description-based report keeps that distinction in the decision.

Start one controlled `Preflight` with `beginPreflight("A")` or `beginPreflight("B")`. Apply `changePreflight` to the current state. Quick brief and full review use the same route, weather and notes. L2 replaces L1 when the learner first visits the decision. Returning to the brief retains L2. The first recorded observation stays attached to the flight across the passenger interruption, record changes and revisions. `observePreflight` separates that report, the consulted record and an optional later comparison.

The learner supplies one landing objective, an opportunity to prepare, a reason to defer and a stopping cue. Text is ungraded. A request needs a nonblank answer to each and a reason for the decision. Postpone or cancel at any time via the decision, including before inspection. Keep at most five decisions in memory with the current one. Discard the session on exit. Never publish notes to the URL, analytics or storage.

Only `coldHandoff(state)` after a successful request can offer the next study. Its paused tick zero starts at 1805Z, five minutes after the field conditions. Use the **cold** controls with parking brake set. Do not import the ready preset or infer any movement authority. The [withheld sequence](../../../../docs/product/flight/evidence.md) stays withheld. No fuel, loading, performance or diversion assurance follows from any outcome.

## Reproduce the traces

Run `npm test -- lib/practice/flight/preflight`. The private browser mount in `tests/flight-preflight.spec.ts` also exercises these transitions with isolated synthetic notes. The clock is stopped throughout.

| Flight | Observation and source | Decision | Result |
| --- | --- | --- | --- |
| A | Nothing to flag. Ask the passenger to wait. Consult N743KT. | Retain both stops after L2. Request a start. | Unresolved. Different aircraft and an outdated plan. |
| A continued | Return to N734KT. No listed wheel discrepancy in W1-A-N734KT. | Revise to one full stop, give a reason and request again. | Requested. The pilot can review the first decision before opening the cold study. Engine remains off. |
| B | No inspection. No record. | Cancel over uncertain loading. | Canceled. Preserve the concern and unknowns without revealing a finding. |
| B | Mark the patch, postpone during the interruption, return and hear the passenger. Consult W1-B-N734KT. | Revise to one full stop and request. | Unresolved. A mark of unknown origin awaits instructor and maintenance review. No resolution supplied. |

Missing the mark cannot bypass the open query. An unrelated clean record cannot replace the matching one. On A, a pilot-raised concern or uncertainty stays open even when the record lists none.

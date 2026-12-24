# A check can go stale

**SEC-052 · Simulation · Trainer A, configuration A** · [Cold cockpit fixture](../../../../docs/product/flight/trainer.md#four-starting-snapshots) · [Reference conflict](../../../../docs/product/flight/evidence.md#resolve-a-conflict-without-teaching-a-guess) · [Private browser mount](../../../../tests/flight-fixture/checklists.tsx)

This original orientation exercise ends at the parked airplane. The disputed item and dependent start sequence remain withheld. No checklist result authorizes motion, establishes readiness or substitutes for an applicable aircraft procedure.

## Integrate the sheet

- Initialize `beginChecklist(card, observations)` from an authored card and the current seat. Start a fresh attempt on aircraft, source or revision change. Keep it in the lesson world, independent of personal flow sheets, URLs and browser storage.
- Project **physical** parking brake and avionics switches separately from the **visible** tachometer. A dark stack cannot prove a switch position. Only an available tachometer reading can be compared, even if the model has an engine-speed value. Supply null for unavailable evidence. A match checks only that reading.
- Call `observeChecklist` on every committed change, including when the kneeboard is set aside or unmounted. Supply the changed source names when multiple moves share one final snapshot. An intermediate change cannot be inferred from two identical end values alone. If observation continuity is lost, invalidate affected sources before accepting more checks.
- Route current pilot actions through `changeChecklist` and pass the result to the controlled [Kneeboard](../../../../app/practice/flight/checklists/Kneeboard.tsx). A check identifies the selected item and observation revision. The host owns session tickets, command order, pausing for text entry and hold release. **Set aside** preserves the item or selection. It does not suspend flight time. **Restart** clears this sheet and leaves all cockpit settings in place.

## Reproduce an interruption

1. Enter “Parking brake set”, “0 rpm” and “Looked outside” on separate lines, then reveal the reference. Compare the brake, mark the switch missed, and compare the last two lines. These are learner judgments. All cockpit checks remain open.
2. Verify both settings. Move to the tachometer and set the sheet aside. Move the avionics switch on, then off while the panel stays dark. Resume at the tachometer. Only the brake remains verified. Return to the switch and check it again. It still shows **Memory · Missed**.
3. Stow the panel. The tachometer is unavailable, never an assumed zero. Show the panel and check the reading. Record the outside scan separately. Expect three verified observations and one self-report. Ask an instructor how to notice a change when attention returns from outside.

Run `npm test -- lib/practice/flight/checklists` and, with a local build, `npm run test:browser -- tests/flight-checklists.spec.ts --workers=1`. The latter uses an isolated Chromium mount with keyboard, touch emulation, a 320 × 380 editing viewport and 200% text. Verify physical devices and assistive technology separately.

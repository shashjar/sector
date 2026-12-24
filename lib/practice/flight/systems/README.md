# Trainer A systems bench

Synthetic configuration A, revision 1. [Aircraft specification](../../../../docs/product/flight/trainer.md) · [Session contract](../../../../docs/product/flight/contracts.md) · [Clock replay](session.test.ts)

## Consumer contract

- Initialize with `coldSystems()` or `runningSystems()`. The latter uses the rounded ready fixture. Optional Ah and L overrides are for independent depletion tests. Preserve the entire state across a checkpoint. Never take a caller-supplied snapshot as a valid aircraft.
- Accumulate valid `SystemsControls` changes in command order. Apply `releaseStarter(state)` to a held key on release, including a release and repress in the same tick. Use it in the session release hook too. It spends no time and keeps latched settings. Drop pending inputs on interruption.
- Call `stepSystems(state, changes, faults)` **once** on a committed physical step. Each step spans 50 ms. Omitted settings persist. Only the scenario can change `alternatorFailed`. Invalid inputs throw before publishing a state. Reject malformed commands at the adapter boundary.
- Motion takes this interval’s `drive` (0…1). Instruments take targets from the returned `state`. Physical `flapsDeg` may lag the selector in `controls.flapsDeg`. Engine reasons and actual values belong to the model and review. A stopped reason records the last stop or failed attempt. A cranking reason identifies a current obstacle to fueled operation.
- On bus loss, darken dependent displays and cancel affected receptions. Invalidate a switched-off receiver **before** processing same-tick delivery. A physical 0 V means a dark voltmeter. The bench assumes a powered alternator warning whenever generation is absent. SEC-059 owns lag, freezes, availability and the one-second restart delay.

## Cross-check

This table uses simulation time at the end of each sampled interval. The first key hold has a connected battery, selected alternator, open valve and run mixture. A 100 s typing pause after 1.05 s makes no change to this trace. The replay checks all rows at 17 ms and 250 ms frame intervals.

| s | Change or observation | rpm | Main V | Ah | L |
| ---: | --- | ---: | ---: | ---: | ---: |
| 0.00 | Cold | 0 | 0 | 8.000000 | 80.000000 |
| 0.95 | 19 intervals on starter | 240 | 24 | 7.975194 | 79.998417 |
| 1.00 | Starter disengages | 750 | 28 | 7.973889 | 79.998333 |
| 1.05 | Key released, avionics selected | 750 | 28 | 7.973917 | 79.998250 |
| 1.10 | Battery isolated, radios dark | 750 | 0 | 7.973917 | 79.998167 |
| 1.15 | Mixture cutoff | 0 | 0 | 7.973917 | 79.998167 |
| 1.20 | Battery connected and mixture restored, still stopped | 0 | 24 | 7.973778 | 79.998167 |
| 2.20 | 20 fresh intervals, avionics still selected | 750 | 28 | 7.946000 | 79.996500 |

The starter bills 94 A during the first hold and 100 A during the second. The end of a successful hold can show 750 rpm while the interval contributes zero drive. Each depletion time is a fraction of the interval, or null without a new depletion. An exact final interval of battery can finish the hold. An empty tank cannot sustain a start. A fuel shortfall partway through an interval withholds drive and can transfer electrical loads to the battery for the remainder.

Loss of power, a stopped running engine or a 60-tick timeout requires release before another attempt. Losing fuel eligibility during cranking resets the 20-tick count while the 60-tick limit continues.

## Limits

No propeller inertia, thermal, balance, density, leaning, detailed battery chemistry or real-aircraft procedures. No motion, radio service, displayed readings, or checklist credit here. The [unresolved lamp check](../../../../docs/product/flight/evidence.md#resolve-a-conflict-without-teaching-a-guess) blocks instruction. A stopped engine and dark panel alone cannot establish a secured aircraft.

Run `npm test -- lib/practice/flight/systems --maxWorkers=1`.

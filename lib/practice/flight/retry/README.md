# Revisit one Ground decision

Fictional Alder Bend, typed simulation. The Busy channel checkpoint follows the first taxi readback at West ramp. It uses the first published sample while both subsequent events are still pending. The orientation shows the actual tuned paths. It does not preview the next transmission or grade the reply.

## Host

Create `createRetries(session, observeParked, westDecision)` once per visit. Call `capture(session)` on each published sample, including pause and resume. Keep the controller out of React render and the pilot projection. Sampling checks the owner, tick and retained count. Only the first eligible sample makes a checkpoint. The opaque [session image](../session/index.ts) clones the world, queued scenario events, generator state and journal together after releasing held controls.

1. On explicit **Stop**, pass the exact paused session to `offer`. A missing offer means no later decision is available. Use [DecisionRetry](../../../../app/practice/flight/retry/index.tsx) with the result. A canceled restart leaves the same controller and evidence untouched.
2. On a deliberate choice, pass the same paused session and offer to `retry`. Refusal returns null without changing the attempt. Otherwise retire draft and device lifetimes, install the returned paused session and show **RetryOrientation** with `from`. Use a fresh input binding on resume. Neither a saved turn object nor a delayed callback owns a new ticket.
3. For a stopped [decision review](../review/README.md), pass the current stopped record and `previous()` to `retryTraces`. Only the receiver supplies heard words. Compare the original and up to three retries in memory. Each shares the original prefix only through the checkpoint. Prior snapshots are detached and frozen. The controller never restores from those snapshots.
4. Dispose on restart, full entry retry, replacement and exit. Abort the host's device work, clear drafts and review references, and exit the old session. Create a new controller even when lesson IDs match. No recordings, storage, URL state or KSQL navigation participate.

## Evidence

The [domain checks](retry.test.ts) follow two receptions at West, tune away for one, recover by requesting a repeat and test stale replies and held controls. A separate moving branch reaches the scheduled change near x = −180 m at 4 m/s. Coasting for 125 ticks covers 25 m. Immediately commanding idle and full brakes covers 5 m in 50 ticks. The checklist record, systems and original radio state are restored, with push-to-talk released. A separate 599/600 clock probe checks one withdrawal and the same random variation. These checks do not make the moving branch a selectable lesson.

The [private browser fixture](../../../../tests/flight-fixture/retry.tsx) supplies a typed request, readback and note. The [browser checks](../../../../tests/flight-retry.spec.ts) cover keyboard, narrow touch, comparison, cancellation and disposal. The host owns the real-time clock. The fixture advances by explicit intervals only.

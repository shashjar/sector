# Changing plan

Fictional Trainer A at Alder Bend. This is a rehearsal about decisions and missing information. No real weather, airport status, prediction, diversion route, separation judgment or operational advice.

Choose **Local flight → Departure → Changing plan** at the Bravo example or West ramp. The running example supports the ordinary departure and following traffic. Configure a receiver on **124.600**. Keep the desired transmitter and monitor selections yourself. On **Card**, request an update, continue the climb exercise, skip or discontinue it, write a return plan, or stop to discuss. Planning the return leaves control with the pilot. Begin the return separately. After explaining your decision in review, compare reports and notes, then try the other choice from the outbound check.

## One scheduled closure

- The rehearsal starts at 1800Z and uses the same 50 ms clock from the ramp. The schedule binds to measured liftoff. At +3 minutes the fictional ATIS changes from Alfa to Bravo. Runway 27 closes 19 minutes 30 seconds after liftoff, rounded up to a whole UTC minute. The broadcast announces that time. Calm wind, clear daylight, visibility 10 SM and all aircraft trajectories retain the existing model. There is no simulated work crew or visual signal.
- Each 12-second ATIS loop carries its own issue. A request on Card bookmarks the next full slot. It never tunes COM, transmits, accelerates the clock or acknowledges a report. Up to 24 requests per attempt. A missed slot reveals no words. A partial one retains only the received fragment. Notes remain linked to the pilot's original copy. An inbound claim of Bravo still requires actual reception.
- A decision records the preceding committed observation, before any words arriving on that step. The outbound retry point is the first eligible published sample at least 150 seconds after liftoff, before choosing a return. A retry restores that same aircraft, clock and receiver history. The learner can compare prior attempts after reflection.
- The last modeled interval ends one tick before the closure. No later approach, radio grant or wheel movement is simulated. Any open movement authority is retired. The exercise holds the last measured position and speed, including a moving rollout. Even if the tail is clear, the lesson ends at this boundary for scope. It does not simulate braking to a stop, a forced maneuver or an unheard controller transmission.

## Reproduction

Run the colocated Vitest suite and the gated Playwright test in `tests/flight-diversion.spec.ts`. The synthetic proof starts at the supplied Bravo hold. Liftoff T12862 places the revision at T16462 and closure at T37200 (1831Z). The early trace lands at T31052 and clears 27 at T32830. A 150-second delay leaves the aircraft on the runway. A 180-second delay leaves it on short final. A 221.4-second delay reaches measured final at T37199. Without the scenario boundary Tower would issue landing clearance on the very next tick. The local exercise withholds that step.

Timings apply only to the synthetic test inputs.

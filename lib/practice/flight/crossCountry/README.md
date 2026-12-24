# Beyond the dam

**Private simulation · Two fictional fields · Instructor review pending**

Choose **Cross-country** in the gated flight preview. Start at 1800Z in steady flight over Dam, 3,000 ft MSL, 357° magnetic, 45 m/s, 72 L aboard. The [Trainer A snapshot](../../../../docs/product/flight/trainer.md) supplies the running airplane. No earlier departure, radio call or authorization is credited.

## Brief the flight

Open **Chart**. All coordinates are east and north in NM from [Alder Bend](../../../../docs/product/flight/field.md). Dam is at (−8, −6). The ridge at (−13, −5) peaks at 1,000 ft MSL. The shelf spans 10–12 NM west and 2–6 NM south at 3,500–4,500 ft MSL. Both fields use 3° east variation.

| Destination | Route | ATIS / Tower / Ground MHz |
| --- | --- | --- |
| Alder Bend | Viaduct → Quarry → 27 → Echo → Foxtrot → West ramp | 124.600 / 119.850 / 121.700 |
| [Copper Lake](../../../../docs/product/flight/copper.md) | South Fork → Mill → 27 → Lima → Lake apron | 125.325 / 118.650 / 121.950 |

Keep Lake Center on **122.450**. One option is to transfer the destination ATIS on COM 2 and monitor it with MIC 1 still on Center. Decide what to defer when traffic calls. Record the weather on **Radio**. Use **Card** to estimate position, minutes and liters to the next point. Mark what you see. A mark sends no radio report.

- **First flight.** Look for a raised crossing 5,400 m north of Dam before the nose hides it. After the Center exchange, tune Tower, choose **Begin arrival** and call from Quarry. Track the assigned reporting point and check traffic. Permission to turn base never grants a landing. The preceding aircraft stops on Delta. Plan Echo for assisted rollout. Verify the stop, obtain the handoff and request a route via Foxtrot.
- **New report.** Recheck the notice and ETA. To divert, change the plan on **Card**, tell Center and fly the turn. Recalculate from your present position. Three river channels meet at South Fork. Begin arrival there, 5.5–8.5 NM north of Mill and within 2 NM either side. Obtain a complete Copper report. Look for a red roof between two towers 1 NM east and 7 NM south of South Fork. Call from Mill, read back the entry and report final. Identify the runway and read back a fresh landing clearance. After landing, read back the exit and handoff, then select Lima. Stop clear before calling Ground.

The chart hides ownship in cruise. GPS supports Dam direct to Quarry only. It can still point to Quarry after a diversion. No local NAV signal is supplied. Heading assistance uses the controls to target the selected magnetic heading, 3,000 ft MSL and 45 m/s. Allow time to turn, release the aid and settle the controls before arrival. Select further assistance one leg at a time.

## What counts as evidence

- One clock advances in 50 ms intervals. Typing pauses it. Estimates and marks refer to the last displayed sample. A newly completed readback cannot authorize earlier movement. At contact the wheels get only the unused fraction of the interval.
- Center covers the supplied cruise. Each ATIS starts a loop every 240 ticks from tick 1. Model reception extends 18,226 m horizontally from its own field center. The [paper workload example](../../../../docs/product/flight/anticipation.md) uses a different 400-tick script. A clipped report or another field's Alfa cannot establish a complete receipt.
- Read back the fully received handoff on Center. Tune Tower on the transmitter. The fictional transfer names when to report. Change frequency now, call over the specified point after starting arrival. The script accepts a station and frequency readback with the callsign, with or without the matching report. A conflicting point requires repair. Finish any current calls and any monitored broadcast from the other field. A destination report in progress retains its words and gaps. Diversion retires the handoff, preserves earlier notes under the original field and requires a fresh exchange. [Center](center.ts) and [Copper](copper/words.ts) accept a bounded vocabulary. Tower starts without landing authority.
- Review separates marks from the closest measured pass within ¼ NM. A close pass cannot establish a sighting. The second leg starts at the closest first pass. The plotted trace samples every ten seconds and can cut corners. Fuel and distance integrate every step.

## Reproduce the comparisons

The [reference pilot](replay.ts) exercises the public command interface at measured opportunities. The [checks](flight.test.ts) independently sum running fuel in liters as (6 + 24 × throttle) / 72,000 per tick. Straight-line planning assumes calm air, 45 m/s and 18 L/h with no turn, descent, pattern, taxi or reserve allowance.

| Leg | Plan °M | Direct NM / seconds / L | Measured NM / seconds / L |
| --- | ---: | ---: | ---: |
| Dam → Viaduct | 357 | 2.916 / 120.0 / 0.600 | 2.916 / 120.0 / 0.600 |
| Viaduct → Quarry | 097 | 5.083 / 209.2 / 1.046 | 5.349 / 225.4 / 0.821 |
| Divert at Viaduct → South Fork | 177 | 10.916 / 449.2 / 2.246 | 11.906 / 490.2 / 2.438 |
| South Fork → Mill | 169 | 7.071 / 291.0 / 1.455 | 7.071 / 297.9 / 1.204 |

- **Alder Bend.** Coverage starts at T221. First complete Alfa ends at T424, handoff at T2284 and readback at T2390. At T2400 the pilot has 71.40 L. Landing authority is issued at T14601, received at T14677, acknowledged at T14745 and used at T16334. Echo stop T18233, West stand T21085, secured T21172 with 67.49 L.
- **Diversion.** Bravo issued at T1200 announces closure at 1804Z. The pilot receives it at T1392. Center withholds a new Alder handoff. The airport closes at T4800. The pilot listening elsewhere misses Charlie. Selecting 177°M from Viaduct misses South Fork by 0.61 NM. Revising to 180°M after T3850 reduces that miss to 0.12 NM in this run. Copper handoff heard T7256, acknowledged T7356, first complete Copper Alfa T7408. Contact T28339, Lima stop T31241, stand T32330, secured T32417 with 64.55 L.
- **Stepped controls.** The [browser pilot](../../../../tests/flight-fixture/crossCountry.ts) uses deliberate waits, separate button presses and time for the radios and switches. Replaying those intervals through the model gives approximately 67.34 L and 64.29 L at shutdown. These times are reproducibility checks, never performance targets.

Cruise allows one diversion, 20 simulated minutes, 24 estimates and 24 marks. A Copper go-around ends on measured positive climb. Braking during assisted taxi ends the exercise at the stop. A manual flight beyond Copper's [local range](coverage.test.ts) stops at the first outside sample, with no radio credit for a missing word. No live stations, personal routes, saved flights or operational advice are involved.

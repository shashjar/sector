# Copper Lake · Flying the last few miles

**Simulation only · Trainer A · Daylight, calm · Instructor review pending**

Use this fictional arrival in the [two-field lesson](anticipation.md). Compare what you could prepare before Mill, what needed a fresh transmission, and what you would leave open. You can stop or choose a go-around. No live weather, real airport, separation service or aircraft-specific procedure is represented.

## Read the field

[Survey and frequencies](../../../lib/practice/flight/crossCountry/copper/field.ts) · [Aircraft limits](trainer.md) · [Verification](../flight-verification.md)

From South Fork, Copper Lake's center lies **4 NM east and 3 NM south**. The hypotenuse is 5 NM, bearing 126.87° true or 123.87° magnetic. Mill is a different target, 1 NM east and 7 NM south of South Fork, bearing 171.87° true. At 44 m/s the ideal direct time to its center is 297.63 s. Track heading, time and the actual scenery. The seat has no ownship pin.

The lake is north of a **single 09/27 strip**. The apron and left traffic for 27 are south. All coordinates below are east and north in metres from Copper Lake center, itself (−7408, −31484) in the Alder Bend frame. Same 100 ft MSL datum and 3° east variation.

| Feature | Observation |
| --- | --- |
| Mill | (−5556, −7408). Runway 27 threshold bears 41.07° true, 9826 m away. |
| Strip | (−900, 0) to (900, 0), 30 m wide. Protected rectangle x ±960, y ±60. |
| Left downwind | Midfield (0, −1852), 1100 ft MSL. Threshold bears 25.92° true there. |
| Lima | Left exit tangent (−440, 0), radius 20 m, then south at x −460. Hold marking at y −60, solid pair south. A southbound aircraft's tail still touches protection at y −66.2. |
| Lake apron | Stop clear on Lima at (−460, −80). Assigned stand (−460, −220). Check for traffic either side. |

## What must happen again?

- The transit host owns the handoff near South Fork. The entry box extends 5.5–8.5 NM north of Mill and 2 NM either side. Continue the same clock, fuel, electrical state, radio history and pilot controls. Earlier permissions end. Even when both reports say Alfa, only a complete Copper Lake ATIS receipt on **125.325** supports this contact.
- Report Mill to Copper Lake Tower **118.650** within 0.25 NM. Receive and read back the entry before joining. Assistance is optional. The southbound join aid is bounded to x −6300…−4850, y −9000…−6750, height 400…520 m above field, speed 41…46 m/s, course 150…210° true and at most 5° bank. These are simulator limits. The aid changes physical controls only. Manual control remains available.
- N734TK is a separate simulated arrival. Seeing an aircraft and receiving a clearance are independent. Check the callsign. The solver requires an established south downwind crossing midfield, then base and final. Report final, identify the runway and complete the landing readback while the path is supported. A readback ending on the contact tick is too late. Choosing a go-around retires landing permission immediately. This variant ends at positive climb or unsupported contact.
- After touchdown, listen for the exit and frequency, read them back and select Lima before the assisted rollout reaches the turn. Without the decision the exercise brakes on the runway. At the measured stop clear of 27, call Copper Lake Ground **121.950**. Repeat the route and deliberately select taxi to the stand. Braking early ends the assisted run. At the stand check actual end states, with no assumed switch order or credit for a paused checklist.

The [closed set of example calls](../../../lib/practice/flight/crossCountry/copper/words.ts) accepts minor punctuation and spelling variants. Unrecognized wording cannot grant movement. Repeating a stored caption cannot replace a missed receipt.

## Reproduce one result

The [domain trace](../../../lib/practice/flight/crossCountry/copper/copper.test.ts) starts at South Fork on tick 0, 180° true, 3000 ft MSL, 45 m/s and 72 L. It selects each aid and submits the example calls at the first tested opportunities. At 50 ms per tick it reaches Mill's reporting circle at 5748, the downwind midpoint at 10945 and first wheel contact at 16128. N734TK occupies protection from 10362 through 11652. Check each footprint independently.

Airborne motion takes 0.81867 of the contact interval. Only its remainder advances on pavement. The tail clears at 18936, the aircraft stops on Lima at 19045 and the stand is reached at 20133. Verification ends at 20215 with 67.61571 L. Sum (6 + 24 × throttle) / 72000 L for each running tick. These are reproducibility checks, never timing targets.

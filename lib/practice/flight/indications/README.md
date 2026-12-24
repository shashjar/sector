# Trainer A indications

Private, local [Trainer A](../../../../docs/product/flight/trainer.md#trace-power-and-indications) bench. The field, devices and signals are fictional. No real navigation, transmission, altitude encoding, automatic sequencing or approach guidance.

## One observation

Call `startIndications(frame, com?)` on a settled starting snapshot. For each committed 50 ms step, first resolve [systems](../systems/README.md) and [flight](../dynamics/README.md) or [surface](../surface/README.md) motion. Then call `stepIndications(previous, frame)` once with the new state, consecutive tick, prepared weather and optional local NAV signal. Supply `{ kind: "air", ...sample }` or `{ kind: "surface", ...state, curvatureRadPerM: sweep.curvatureRadPerM }`. A parked initial frame uses zero curvature. A pause consumes no ticks. Withhold unsupported motion or weather upstream.

- `changeInstruments(s, command)` handles pilot actions without advancing time. Retain `s.stack.com` as the one [COM](../com.ts) state, including generation counters. Keep it when guidance or pressure is unavailable. Host text editors can pause before dispatching standby entries. Only the private fixture supplies the optional frozen-gauge list to the clock step.
- `instrumentSeat(s)` drives [Instruments](../../../../app/practice/flight/instruments/Instruments.tsx). Pass `panelReading(seat)` to the [3D panel](../interior/panel.ts). Its fixed 29.92 inHg window requires matching pressure. On mismatch, suspend with `instrumentLimit(seat)`, keep the independent text readings and withhold the 3D panel. Display off-scale separately from missing data.
- For a physical pick use `stackControls[id]` and `seat.positions[id]`. Dials turn clockwise in degrees from upright. A detent sends `turn` with direction ±1. Each momentary key travels 2 mm and sends one `press`. Keep press/release animation in the input host. Dark selectors retain their physical positions. Electronic controls require a ready avionics bus. The panel contract retains saved values, so always mask dark readouts, including accessible names. Loss discards unfinished entries and pending reception. Each powered group restarts on its 20th consecutive powered tick.
- Only the stopped review gets `s.gauges` and `s.tick`. Compare the displayed sample, its time and its current simulated target. A held sample also has a working reference propagated from the same history with normal lag. Unavailable or off-scale readings cannot support numerical comparisons.

## A single local course

DAM (−14816, −11112) to QUARRY (−5556, −7408) in [field meters](../../../../docs/product/flight/field.md). Use the half-open along-track interval from DAM up to QUARRY. The CDI shows the course relative to the airplane, positive right. Full scale is ±1 NM. At midpoint (−10186, −9260), move 926 m north for 46.42% right or 926 m east for 18.57% left. Clip beyond full scale and flag outside the interval. Do not center an invalid needle.

NAV requires the matching usable fixture signal on 111.500 MHz. GPS requires an explicitly activated DAM → QUARRY leg. Position steps through draft slots then loaded legs. Fix selects a local waypoint. Add, Load, Activate and selecting the CDI source are independent. Changing the loaded route invalidates the old leg. Editing the draft leaves the active leg intact.

### Read the navigator during cruise

In the gated **Arrival prep** lesson, enter the first flight, resume, open **Radios → Route** and add DAM. Increase Fix once and add QUARRY. **Load** copies the draft. **Activate** selects the loaded leg. With NAV selected there is no usable signal here. Choose **Source** to select GPS. Editing a new draft changes neither the active destination nor the CDI.

**BRG** is the magnetic bearing from the current position to QUARRY. It can change as the airplane moves. It does not prescribe a heading to fly or account for wind. Distance is the horizontal range to that fix in nautical miles. The deviation needle still refers to the DAM → QUARRY line. A full-scale needle can mean a larger deviation. The adjacent TX/RX line shows the selected transmitter and available listening paths. A route selection cannot tune a radio or confirm reception.

| Fictional sample | Horizontal range | BRG | CDI |
| --- | --- | --- | --- |
| DAM, before moving | 5.39 NM | 065°M | Centered |
| 20 s north of DAM at 45 m/s in calm air | 5.22 NM | 070°M | 45% right |
| 40 s on the same track | 5.10 NM | 075°M | 90% right |
| 0.5 NM north of the leg midpoint | 2.55 NM | 076°M | 46% right |

Use the difference in field meters from the airplane to the fix. Divide its length by 1852 and subtract the field's 3° east variation from the true clockwise angle. Wrap before formatting. Positive ranges under 0.01 NM show `<0.01 NM`. At or beyond the perpendicular through QUARRY, both values disappear.

**END** records passage from inside the activated leg through that perpendicular, even with NAV selected or power interrupted. This concerns the same physical course wherever the pair occurs in the route. Changing from leg 1 to leg 3 of DAM → QUARRY → DAM → QUARRY, editing or reloading cannot clear it. To use the course again, select a loaded DAM → QUARRY leg and press **Activate** anew within the interval, with avionics ready. A valid NAV signal remains independent.

Starting outside the segment or crossing with no matching leg activated does not establish passage. There is no automatic sequencing, turn cue, approach mode or clearance. The [flight test](../../../../tests/flight-preparation.spec.ts) checks the same digits on the moving cockpit, keyboard and touch views.

## Reproduce

Run `npm test -- lib/practice/flight/indications` and `npm run test:browser -- tests/flight-instruments.spec.ts`. The [isolated mount](../../../../tests/flight-fixture/instruments.tsx) exercises keyboard and 320 px touch against the same stack and 3D panel. The first turn advances five seconds with a frozen heading. Read the panel before opening review. One fine COM 2 step, transfer and MON 2 select 124.600 MHz without moving TX from 122.450. No broadcast is inferred.

| Check | Physical target | Indication |
| --- | --- | --- |
| Level at 45 m/s, 000° true | 3000 ft MSL | 87.47 kt, 357° magnetic |
| 60 s at 4° climb, 45 m/s | 3617.92 ft MSL | 3615.08 ft MSL, +617.92 ft/min |
| Coordinated 20° right bank from 350° true, 10 s | 032.46° magnetic | Heading 031.66°, compass 030.30°, 4.55°/s right, centered ball |
| [Interrupted descent](../../../../docs/product/flight/flight-deck.md) at tick 40 | +13.59 ft/min | −241.47 ft/min with normal lag |
| Browser turn from 000° true at tick 100 | 019.7° magnetic | Heading 357° held, working reference 018.9°, compass 017.6° |

The [numerical checks](index.test.ts) advance the coupled aircraft and compare filtered samples to independent reference vectors within 0.001 in the stated units unless rounded for display. [Stack checks](stack.test.ts) cover all 200 NAV channels, both deviation signs, all 32 physical controls and interruption. These checks establish internal agreement only. Instructor review and cockpit integration remain separate.

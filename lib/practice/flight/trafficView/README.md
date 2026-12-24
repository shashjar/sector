# Traffic through the windscreen

Private, paused observations of the [Alder Bend field](../../../../docs/product/flight/field.md). The
[neighbor tracks](../neighbors.ts) share a clock starting at the quarry call. Each observer is an
independent sample, not a continuation of the previous flight. The panel uses matching synthetic
snapshots. No route, clearance, separation rule or pilot action follows from a button on this desk.

## Continuous host

- Advance neighbors, airtime, receipt and aircraft on the same 50 ms tick. Only complete
  `hearNeighbor` results update the last report. Show interrupted captions as heard.
- Call `protection(traffic, observer)` every committed tick even with no rendering, reception or
  pilot attention. Include on-ground state explicitly, including zero-height lift-off. Pass
  `checking: "27"` only at a scripted use check. Record overlaps, touches, unknown measurements and
  conflicts in review. A touch counts. An unknown measurement cannot establish a clear runway.
  These are instantaneous samples, sufficient for the authored slow boundary transits.
  Continuous aircraft motion still needs the host’s swept checks.
- Mount `mountTraffic(canvas, read)` from the [traffic layer](../../../../app/practice/flight/trafficView/layer.ts)
  instead of a second seat. Submit an immutable deck frame plus `targets(traffic)` to `show`. The
  callback supplies the matching frame and anonymous `cues` for both WebGL and text.
  Null means no measurement. An empty list means no distinct mark in this view.
  Call `dispose` when the seat leaves the lesson.
- For a deliberate sighting claim, keep `evidence(frame)` and the exact traffic and complete report
  at that instant for detached `association`. A pending or stale view cannot confirm the claim.
  A visible shape and a consistent claim still cannot prove recognition. Never derive a clearance,
  steering input or radio transmission from these results.

## Reproduce the comparison

Run `npm run test:browser -- tests/flight-visibility.spec.ts`. The fixture captures the views in
the browser test output. The simulation clock is in seconds.

| Observer | View | Independent check |
| --- | --- | --- |
| Bravo, 18.75 | Forward, then 4× | The eye is 0.28 m left of a target 91.3 m north, 0.35 m below. The relative bearing is 0.176° right at 91.30 m slant range. |
| Downwind, 195.35 | Left, 32× | From 465.75 m east, the 3° pitch moves the eye 0.089 m aft. The lead is 2578.5 m east and 1851.72 m left of the eye, 41.232° left at 2816.37 m. |
| Overflight, 271.70 → 278.85 | Low, 32× | A silhouette disappears below the cowling. Raising the eye from 1.70 to 1.78 m restores it. Runway 18 clears while 27 remains occupied. At 315 the panel blocks it. At 342.50 it is behind. |
| Final, 342.50 | Ahead, 32× | Echo exit still occupies 27. Delta cleared at 315. The uninterrupted final report arrived at 172.95. Losing one word retains the report from 158.35. |

The size thresholds are conservative display choices, not human visual acuity. Eight rays test real
airframe surfaces against the two camera passes, weather and solid obstructions. Below 5 × 1 CSS
pixels of visible spread there is no cue. A silhouette needs 10 × 2 and four visible rays. Between
these thresholds show an indistinct mark. Optical enlargement is a study aid. Neighbor attitude
uses heading only because the authored tracks have no pitch or bank.

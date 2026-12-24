# Seated radio stack

Private, stationary Trainer A rehearsal at Alder Bend. The cockpit and its five
radios and instruments are fictional. There is no station, microphone, audio,
surveillance service or signal in this fixture. The knobs do not invent a
weather report, transmission, position or usable course. No tail-specific
equipment or operational approval is implied.

## Try the destination exercise

[The private mount](../../../../tests/flight-fixture/stack.tsx) registers
`stackLesson` with `FlightRoom`. Run the isolated Chromium checks in a locally
built preview with `npm run test:browser -- tests/flight-stack.spec.ts --workers=1`.
The mount is absent from the application routes. Its only requests are local
styles and fonts.

Select **Radios** or inspect the unit in the seated view. The selected unit
responds to its own visible controls. Turn around the center of a knob. Slide
off a key to cancel before release. **Fit** returns to the full unit.
**Detail** enlarges it. Pan across the face, or use **Text view** and the
same controls. Home on the canvas restores the seat scan. The numeric readouts
and selector positions come from the last committed tick.

The accessible controls use one deliberate key press per step. On a focused
dial, Right or Up increases, Left or Down decreases. Volume also accepts Home
and End. Enter and Space operate a key. Selecting a standby value in this
fixture pauses for exact entry. Cancel leaves time paused. **Set and resume**
changes standby only. Releasing a held Enter cannot submit the new editor.

### Keep 122.450 available for calls

Start with COM 1 selected on 122.450, COM 2 on 119.850 and its standby on
124.575. The same-tick test submits three commands before the first 50 ms
sample. The review preserves their order and the result of each action.

| Action | COM 2 active | COM 2 standby | Selected TX | Receive paths |
| --- | --- | --- | --- | --- |
| Turn COM 2 inner one step clockwise | 119.850 | 124.600 | 1 | 1 |
| Transfer COM 2 | 124.600 | 119.850 | 1 | 1 |
| Monitor COM 2 on Audio | 124.600 | 119.850 | 1 | 1 and 2 |

Transferring before turning gives 124.575 active and 119.875 standby. Selecting
MIC 2 changes the working transmitter. Volume zero removes both receive paths.
The yoke button models physical travel only. The [COM model](../com.ts)
remains the sole authority on selected transmit and receive paths.

### Keep the guidance flag in sight

The outer encoder on the navigator selects an insertion point or loaded leg.
The inner encoder selects a fictional fix. Adjacent duplicates block loading.
Loading DAM → QUARRY → BRIDGE leaves the route inactive. Only DAM → QUARRY
supports activation here. Selecting GPS and activating that leg on this ramp
still leaves the CDI flagged. NAV tuning uses 50 kHz increments, COM uses
25 kHz. Neither tuning nor selecting a source provides a signal.

The transponder accepts four octal digits. Code entry can be corrected or
canceled before the fourth digit. Mode selects STBY, ON or ALT. No altitude is
reported. Power loss clears partial entry, leaves the committed code and
physical selectors in place, and darkens the displays through startup.
An unmatched pressure sample suspends the exercise and withholds the 3D
panel. The independent text observations remain available.

## Integrate a seated lesson

Supply `ReachDeck` with a committed seat, cockpit settings and the running
input lifetime. Without the optional `stack` connection the units remain
read-only. A connected host passes these fields.

- `reading` carries `positions`, `selector` and `avionics` from
  [instrumentSeat](../indications/index.ts) for the same tick as
  `seat.indications`. A complete instrument seat also satisfies this type.
- `enqueue(action)` returns a boolean and submits that exact
  `InstrumentCommand` to the running host. A rejection releases the grip and
  pauses the lesson. The host owns the clock, signal and [model](../../../../app/practice/flight/stack/bench.ts).
- Optional `edit(id)` opens a host-owned paused editor for `com1`, `com2` or
  `nav`. Omit this field for a separate editor. Optional `transmitHint`
  describes the host’s text entry point.
- Optional `initialLook` on `ReachDeck` sets only the initial view. Home always
  restores scan.

Physical picks start on the first visible solid. Presses are reversible within
a frozen cap footprint. A changed camera, lost pointer, power transition,
alternate view or aborted input lifetime releases a grip. Renderer loss during
a grip also pauses. Only committed selector angles and transient cap travel
move hardware. The [geometry checks](../../../../app/practice/flight/stack/hardware.test.ts)
exercise every independent target before and after movement from the seated eye.

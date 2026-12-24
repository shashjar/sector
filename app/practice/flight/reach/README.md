# Reaching controls in Trainer A

`ReachDeck` mounts inside a private flight lesson. Supply a single committed `SeatSnapshot`, the matching `cockpitSeat` assist, look and electrical state, and `FlightControls.input` from the running seat. Pass `null` for paused or review. Both the geometry and the named buttons use one `useControlInput` binding and one command queue. Revoke its signal and call `releaseCockpit` when ending active input. The host advances `stepCockpit` once per 50 ms and suspends on a rejected command.

## Rehearsal

Choose a group under the windshield to look closer. Fit frames all its travel. Detail magnifies from the same eye. The detents and strokes come from the [flight deck](../../../../docs/product/flight/flight-deck.md). Gestures starts off. Return restores the previous view. Move the eye with Seat, Shift and arrows, or Page Up and Page Down. Only the first solid under the cursor can move. A yoke shaft may hide the key even at full magnification.

In **Switches**, **Pedals** or **Floor**, release your grip and choose **Lean** to change the sight line. Part of the key can still be hidden. Use the named control if the visible part is hard to reach. **Sit back** restores the exact angle and zoom you had before leaning. **Return** or Escape leaves inspection.

| Reach | Input | Confirmation |
| --- | --- | --- |
| Electrical | Press and release on the same upper or lower face | Rocker angle and switch setting. Bus or display readiness is separate. |
| Ignition | Turn through 45° stops. Hold the end position for Start. | Key angle and indicated rpm. Release returns Start to Run. The engine model decides if the starter cranks. |
| Engine and brakes | Drag along a stem. Pull the brake to set. | Black throttle moves continuously. Red mixture and brake handles have two stops each. |
| Flaps | Move the white paddle down or up through 0°, 10° and 20°. | Selector and indicated angle can differ. |
| Floor | Roll the aft rim down for nose up. Turn the valve clockwise from above to open. | Trim index moves in 15° wheel steps. Fuel handle turns 90°. |
| Yoke | Pull down and steer sideways. Hold the red thumb switch separately. | Travel in mm, roll in degrees, transmit button position. Assist owns pitch and roll until Take yoke. |
| Feet | Hold the lower pad for that rudder or the top for linked brakes. | Pedal displacement and toe angle return on release. |

Each group also offers named actions beneath the setting. Tab to a button and hold Space or Enter for momentary controls. Arrow keys work on the focused yoke, pedals, throttle and trim controls. Use deliberate presses for individual steps. On those controls, Q and E hold a left or right glance. Release to restore the same lens. Losing focus during a hold pauses. Resume never presses a control. Text view and the graphics fallback preserve the same underlying switches.

## Limits and verification

This is one fictional, stationary bench. There is no teaching sequence, motion, force feedback, radio connection or assessment of real reach. Finger size, parallax and aspect ratio limit precise picks. Use the named controls if a part is hidden or too small. Pedal holds use full deflection. The alternative controls rehearse decisions without testing three-dimensional reach. The private bench supplies illustrative instrument lags only.

`tests/flight-reach.spec.ts` mounts `tests/flight-fixture/reach.tsx` with isolated browser access. Mouse, keyboard and touch set the same three independent rocker values without help. The test compares ordered actions and sources. It also verifies interruption, grip contention, assistance, typing and loss of graphics. The fixture retains only a short in-memory command trace for assertions. No lesson route imports the bench.

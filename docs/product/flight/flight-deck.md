# The view from Trainer A

**SEC-102 · Sector original · Configuration A, deck revision 1 · 24 December 2026**

**Simulation · Fictional field · Engineering review only**

In the go-around test the nose rises toward the horizon. Two seconds later the airplane is climbing but the vertical speed needle still points down. Keep both observations possible from the same seat.

[Trainer A, revision 1](trainer.md) fixes the datum, nominal eye, principal surfaces, instrument centers, control travel and systems. Treat them as exact **within this fixture**. The extra shapes, reach envelope, markings, detents and views below are original design estimates for [cockpit review](../cockpit.md#review-before-calling-the-experience-immersive). Nothing was measured on an aircraft. The [installation review](n458sp-sources.md) supplies no geometry, artwork, procedure or equipment for this design. Keep it gated pending [instructional and visual review](evidence.md).

## One eye for the world and the airplane

Use meters in **(forward f, right r, up u)** from the midpoint of the main tire contacts at rest. Transform the aircraft and eye together. In a right-handed renderer map the [field](field.md) from east, north, height to `(east, height, −north)`. A local point maps to `(r, u, −f)`. Add the translated datum after applying `Ry(−heading) Rx(pitch) Rz(−bank)` to the column vector, angles in radians. Heading is true. Positive pitch raises the nose and positive bank lowers the right wing. Heading 090° at rest puts the eye 0.28 m **north** of the datum.

| Part | Construction |
| --- | --- |
| Left seat | Nominal eye **E = (0, −0.280, 1.700)**. Limit combined seat adjustment and lean to f −0.060…+0.090, r −0.390…−0.150, u 1.620…1.780. Cushion centered at (−0.055, −0.280, 0.850), 0.42 fore-aft × 0.46 wide. Backrest at f −0.265. Leave knee wells open. |
| Enclosure | Floor u 0.48, ceiling 1.98, sides r ±0.62. Front posts are opaque vertical cylinders at f 0.46, r ±0.60, radius 0.020 from u 1.23 to 1.98. Side openings run from f −0.52 to the posts, u 1.23…1.92. Give the rear jambs and upper rails 0.04 depth. The wing underside at u 2.02 spans f −1.10…+0.45. Check high traffic against it. |
| Windshield | Join the lower corners (0.67, ±0.55, 1.50) to the header at (0.46, ±0.55, 1.95). Close the gaps to the posts with curved clear quarter panes and opaque cheeks below the sill. A clear pane passes a pick ray. A pillar stops it. |
| Glare shield and nose | Matte hood f 0.59…0.67, r ±0.55, u 1.477…1.500. Join the forward lip to the opaque cowl at (1.60, ±0.38, 1.34), tapering linearly in width and height, then fall away to the nose tip at (2.00,0,1.17). Keep the highest audio legend below u 1.443. |
| Fascia | Span r ±0.55, u 0.93…1.46, face `f = 0.56 + 0.20(u − 1.10)`. In the side view the top is at f 0.632 and the foot at 0.526. Unit normal toward the seat is `(−1,0,0.2)/√1.04`. Round the end returns into the sidewalls. |
| Pedestal | r −0.050…+0.122, flat top u 0.700 from f 0.10 to 0.30. Rise to the panel foot at f 0.526. Support the trim axle on a raised spine. Leave the wheel's aft rim and the fuel selector exposed. |

### Check the frame before adding detail

Use a rectilinear camera. Start the **scan** aligned with the nose, looking **26° down**. Offer forward, down (55°), left and right (±75° yaw) glances, continuous look to ±110° yaw and 30° up…78° down. Save eye, gaze, lens and input focus before inspecting. **Return** restores that view over the *current* aircraft state. **Recenter** returns to the scan. Respect reduced motion. Never swivel the camera because a call arrived.

After reserving persistent controls, center the largest viewport of aspect 2:3…16:9. Leave spare space for controls or the kneeboard. Cap the scan at 102.45° horizontal even on ultrawide screens. Use a 0.030 m near plane for the cabin. If distant terrain needs separate depth precision, draw it first with identical eye, orientation and lens. Clear depth before drawing the cabin. Keep the same structural occlusion tests for every view, pick and alternative description.

For viewport W × H in CSS pixels take focal length `L = min(W/(2 tan 32°), H/(2 tan 35°))`. Rotate the eye-relative vector into camera right, up and positive depth X,Y,D. Reject points at or behind the near plane. Add viewport offsets to `(W/2 + LX/D, H/2 − LY/D)`. With zero look yaw and depression δ, use X = Δr, Y = Δf sin δ + Δu cos δ, D = Δf cos δ − Δu sin δ.

| Available area | Viewport, inset | L | Level horizon / nose rows | Attitude aperture / COM 1 unit centers (x,y) |
| --- | --- | ---: | --- | --- |
| 1280 × 720 | Full | 514.13 | 109 / 238 | (640,380) / (871,395) |
| 568 × 300 | 533.33 × 300, left 17.33 | 214.22 | 46 / 99 | (284,158) / (380,164) |
| 320 × 480 | Full | 256.05 | 115 / 179 | (160,250) / (275,257) |
| 320 × 568 | 320 × 480, top 44 | 256.05 | 159 / 223 | (160,294) / (275,301) |
| 2560 × 1080 | 1920 × 1080, left 320 | 771.20 | 164 / 357 | (1280,570) / (1626,592) |

Check within 1 CSS pixel before rounding for rasterization. At 1280 × 720 the upper end of the left grip axis projects to (509,682) with the hub just below frame. Looking down reveals it. At 320 × 480 the left post is off-screen at eye height. Its foot remains visible near x = 28 at the sill in the scan. A left glance must bring the post into view. Keep the outside horizon moving behind rigid instrument centers in bank.

### Rays to test from the seat

Inspect the [seat and door lining](../../../app/practice/flight/interior/upholstery.ts) in the downward and side glances. The shaped seat, floor and armrest are physical surfaces in the cabin. [Recessed window trim](../../../app/practice/flight/outside/windowTrim.ts) must stay outside the clear apertures. Test [clear sight past the sill, closed seams and room for the knees](../../../app/practice/flight/interior/upholstery.test.ts) with the same eye and head travel. Preserve the first visible obstruction when reaching for a switch or looking for traffic.

- **Ground.** From E the glare lip is 16.62° down and the nose 12.68°. On the ray 0.28 m left of center the ground first clears the nose beyond f 7.56. At the low aft eye (−0.06, −0.28, 1.62) the lip wins at 9.335°, ahead of the nose at 9.574°. The cutoff moves to f 9.795. Recompute from the actual eye. Never draw a hidden hold line over the nose.
- **Approach.** At pitch +4.80° a distant aim 3° below the horizon is 7.80° down in the body frame. Ray height `1.70 − f tan 7.80°` clears lip and nose by 108 and 141 mm. At pitch +8.84° the nose margin falls to 25 mm and the low aft eye loses the aim. For the [near flare case](trainer.md#reproduce-the-checks), transform the point (650,0,0) from datum (711.498,0,2.462709) heading 270°, pitch 4.798631°. Its body position (61.076,0,−7.599) gives 8.66° vertical depression and 116 mm nose clearance. Preserve runway edges and the distant end as near pavement disappears.
- **Side.** At eye height the left post blocks −36.87°…−32.78° yaw. The [Charlie board](field.md#check-the-stopping-room) is 17.8° left at the first candidate reading distance. Its 0.70 m letters at forward distance 42.8 m project to 18.1 / 4.5 px at 1280 / 320 width in a separate straight-ahead 60° horizontal view. Looking closer can enlarge a visible cue. It cannot reveal a hidden one.
- **Parallax.** Move E 0.10 right at fixed attitude. The heading bezel center shifts from 0° yaw to −9.62°, the left post from −34.82° to −42.40°, a point 100 m straight ahead of the original eye only to −0.057°.

## Read the panel

Use satin charcoal faces, ivory indices and low-gloss, slightly raised black bezels. Give switches a visible pivot, panel gap and shadow. Use shape, lettering and position alongside color. No ornamental controls. Recess the 0.082 m dials 0.012 behind 0.090 outer rings, measured along the face normal. Keep the pointers above the scales and under separate clear lenses. Reserve the inner 0.027 radius for essential numbers. Verify oblique views against the actual rim.

Front view, looking forward. Positions are face centers **(r,u)**. On single-ended round scales place zero at seven o’clock, increasing clockwise to five o’clock. The instrument faces have no clickable adjustments. Focus or select **Read** for the indicated value, units and visible flags. Use the [source and lag table](trainer.md#trace-power-and-indications). A frozen needle still reads its last position. Reveal a hidden failure only in review.

| Placement | Indication and markings |
| --- | --- |
| u 1.37, r −0.40 / −0.28 / −0.16 | Pitot/static airspeed 0…120 kt clockwise, tens labeled, below 10 m/s off scale. Main-bus attitude with fixed aircraft, moving sky and earth, 5° pitch steps and bank ticks at 10°, 20°, 30° each side. Static altitude in ft MSL with 1,000 and 10,000 ft per clockwise revolution, 20 ft ticks, fixed matched 29.92 inHg. |
| u 1.25, same columns | Main-bus turn needle with marks at ±3°/s, ball opposite yaw offset. Main-bus magnetic heading, clockwise numbering. The card turns left under a fixed index on a right turn. Static vertical speed, zero at left, climb above and descent below, ticks every 100 ft/min to ±2,000. Flag readings beyond the scale. |
| (−0.505,1.37) and (−0.16,1.13) | Independent mechanical magnetic compass, 0.064 outer diameter, fixed index. Avionics-powered course deviation indicator (CDI) with source, centerline, signed deflection and invalid flag. Show a usable needle only for a valid selected source. No adjustable course, heading bug or barometric control. |
| u 1.37, r +0.185 / +0.305 | Mechanical tachometer 0…3,000 rpm in 100 rpm steps. Mechanical oil pressure 0…80 psi in 10 psi steps. |
| u 1.25, same two columns | Main-bus fuel 0…80 L and actual flap extension 0…20°. Below at (+0.185,1.13) put volts and alternator warning. Lose electrical indications immediately with their bus. Leave switches in place. Respect the one-second powered restart interval. |

```text
Pilot facing forward · order only          Center stack          Right
           −.40     −.28      −.16            +.035          +.185    +.305
 1.42                                         AUDIO
 1.37  MAG  IAS      ATT       ALT                            RPM      OIL
 1.35                                         COM 1/NAV
 1.27                                         COM 2
 1.25       TURN     HDG       VSI                            FUEL     FLAP
 1.17                                         NAVIGATOR
 1.13                          CDI                            BUS
 1.08                shaft
 1.07                                         XPDR
 0.99  BAT ALTR  AV  KEY  PARK      THROTTLE  MIXTURE  FLAPS
```

Use 4.5 mm numerals on the dial and 6 mm frequency digits. Project endpoints along panel up `(0.2,0,1)/√1.04`. At the recessed attitude center a numeral is only **3.1 px** in the desktop scan and **1.6 px** in portrait. **Inspect** aims at the part from the same eye. At L = 2,400 CSS px it becomes 14.6 px and a digit at COM 1 active center about 18.6 px. Allow L = 3,200 for the CDI (14.7 px), panning and larger text. Aim for at least 14 CSS px per essential character in detail and test actual legibility. When the face cannot fit, offer the same visible evidence in larger text. Never redraw a hidden needle over the rim.

## Move a control and check its effect

Pick the first visible solid, with distinct hit surfaces for each ring, cap and key. Capture one pointer and its starting axis until release. Drag along the projected travel or around the shaft. When travel is nearly end-on, provide named push and pull actions. A miss, an obscured part or a neighboring knob must never move a control. Keep a visible focus ring. Provide 44 CSS pixel minimum touch actions in **Inspect** or **Text steps**, without enlarging hit boxes over adjacent parts.

Route pointer, keyboard and touch through the same [pilot commands](contracts.md#who-can-change-what). Tab by flight controls, lower panel, indications and stack. Use arrows for signed axes, steps and selections, Home/End for slider limits, Enter for a press, Space held for a spring action. Expose value, direction, detent, units and power separately. Release held inputs on blur, pause, lost capture or device change. Keep latches. Releasing Look cannot release Brake. Suppress repeat on switches and all flight shortcuts in text fields.

| Physical target | Motion, stops and equivalent action | What changes |
| --- | --- | --- |
| Yoke shaft (0.33,−0.28,1.08) | Pull toward seat by 0.060 for full nose up, push 0.060 for down. Rotate clockwise 90° for full right, opposite for left. Hold **Pitch** and **Roll**, center on release. | Mechanical. Move the whole wheel. Pitch and bank respond through the flight model. |
| Left grip, 0.135 left and 0.090 above hub at neutral | Hold **Transmit**. Depress the seat-facing thumb button 0.002. Spring out on release. | Key only the selected powered active COM. No microphone access. |
| Pedals (0.55,−0.39 / −0.17,0.66) | **Rudder right** drives right pad 0.050 forward and left aft. Reverse for left. **Toe brake** tips each upper edge forward 0…15°. All spring to neutral. | Mechanical yaw/steering. Average toe inputs, or apply one linked **Brake**. No differential steering. |
| Lower row u 0.99, rocker centers f 0.525, r −0.49 / −0.43 / −0.37 | **Battery**, **Alternator**, **Avionics**. Latching rockers 0.028 high, ±12° about right axis, press upper end for on. | Battery connects or isolates both supplies. Check 24 V battery or 28 V generating. Alternator needs running engine. Avionics needs main power. |
| Ignition (0.515,−0.28,0.99) | **Ignition** turns clockwise OFF → RUN → START at 45° intervals. Hold **Start**, release to RUN. | Powered starter. Running ignition survives bus loss. Check rpm separately from key position. |
| Parking handle r −0.18, u 0.99 | **Parking brake** pulls from f 0.515 to 0.485 and latches only at rest. Push to release. | Mechanical full braking, limited holding power. Verify motion independently. |
| Black round throttle and lobed mixture r −0.080 / +0.005, u 0.99 | **Throttle** slider f 0.445…0.525 increases demand 0…1 as pushed. **Mixture** pulls to cutoff or pushes to run at those same stops. | Mechanical. Check stem extension and engine response. No leaning model. |
| Flap paddle f 0.490, r +0.105 | **Flaps** steps down at u 0.990 / 0.970 / 0.950 for 0° / 10° / 20°. Reverse to retract. | Selector latches. Main power drives surfaces 5°/s. Loss stops travel in place. |
| Trim wheel (0.230,0.035,0.820), transverse axle, radius 0.060, width 0.020 | **Trim nose up** rolls exposed aft rim down. Reverse for down. Steps of 15°, hard stops one revolution each side. | Mechanical trim persists after release. Use a separate moving index so the two limits look different. |
| Fuel pivot (0.200,0.080,0.720), handle length 0.028 | **Fuel valve** rotates clockwise viewed from above, pointing forward OFF to right ON, 90° stops. | Mechanical. Fuel availability still depends on quantity. Opening it cannot restart the engine. |

### Fit the stack

Center five flush, 0.160 wide units at r +0.035. In this table **s** is the rightward offset from that center. All u coordinates are absolute. Put the labels above each action. Use 0.014 square momentary keys with 0.002 depression and 0.022 diameter single knobs. Concentric dials have a 0.026 knurled outer ring and a 0.014 ridged cap projecting 0.016 and 0.028 along the outward normal. On these dials clockwise adds one step per 15° click. Focus each diameter independently. Provide named **Increase**, **Decrease** and **Press** controls. No push function on a dial.

Only the avionics bus enables the electronic keys, tuning, reception, transmission and guidance. Unpowered keys can physically depress without committing. Physical selectors retain position. Darken displays, discard incomplete digital entries and cancel pending reception on power loss. Restore committed settings without replaying missed traffic.

| Unit, center u and height | Picking centers and effects |
| --- | --- |
| Audio 1.420, height 0.056 | At u 1.420, **MIC** s −0.059 has two rotary stops 45° apart, clockwise 1 → 2. **Monitor 1 / 2** keys s −0.025 / +0.002 toggle independently. **Volume** s +0.052 turns smoothly through 270°, 0…100, arrows step by one. Show the selected transmitter and each receiver’s state. MIC always selects its own receiver. Zero volume leaves transmission possible. |
| COM 1/NAV 1.350, height 0.076 and COM 2 1.270, height 0.070 | Use u 1.368 for COM 1, 1.332 for NAV and 1.270 for COM 2. Each row shows active and standby at s −0.055 / −0.015. **Transfer** s +0.017 swaps valid channels. **Whole / fine** s +0.052 tune standby only. COM wraps 118…136 MHz and 000…975 kHz independently in 1 MHz and 25 kHz steps. Reject invalid typed input without rounding. NAV uses a separate synthetic 108…117 MHz / 000…950 kHz pair with 50 kHz fine steps. Tuning alone supplies no signal. |
| Navigator 1.170, height 0.112 | At s +0.052, u 1.183, outer selects draft position or loaded leg, inner steps through local fixes. Wrap available choices. At u 1.133 and s −0.060 to +0.060 spaced 0.024 place **Add**, **Delete**, **Load**, **Activate**, **Source**, **Cancel**. Show draft and loaded route separately on the left. Cancel reverts draft. Loading a changed route invalidates the old leg. Activate only a valid loaded leg. Source toggles NAV/GPS independently. Flag NAV without a matching usable signal, or GPS without a valid active leg. |
| Transponder 1.070, height 0.070 | At u 1.053, digits **0…7** span s −0.066 to +0.067 spaced 0.019. At u 1.084 show code and pending digits at left, **Clear last** and **Cancel** at s 0 / +0.023. The fourth octal digit commits. **Mode** at +0.055 turns clockwise STBY → ON → ALT in 45° steps with end stops. Mode cannot set code. ALT needs a usable altitude source for altitude reporting. |

Reuse the [COM, routing, route validation and code rules](../../../lib/practice/avionics.ts). The NAV tuning grid and navigator layout are bench proposals. Withhold unmodeled functions even on a lit unit. No live services, automatic route activation, approach guidance, automatic trim, autopilot or emergency behavior.

## Check a reach before accepting a pick

Model the wheel around its moving shaft with a 0.012 radius crossbar out to r offsets ±0.135. Grip capsules of radius 0.015 run from −0.040 through +0.090 vertically at those offsets. Rotate all offsets clockwise in the panel view. Include a hub of radius 0.028 and shaft of radius 0.014 through to the panel. Test these rays with other inputs at neutral. Check intersection along the entire segment, including the first solid hit.

| Test | Expected from the nominal eye | Recovery |
| --- | --- | --- |
| Static jig, yoke fully forward and rotated 90° | Ray to the ignition center reaches f 0.390 at r −0.280, u 1.162. It hits the vertical crossbar. | A 0.100 right lean clears the bar but **still hits the shaft** by 1.45 mm. Move the eye to (0.060,−0.150,1.640). The center ray clears the 0.014 shaft by 3.65 mm. Verify the visible key surface before enabling a pick. |
| Left pedal center, neutral yoke | At f 0.330 the ray is at (r −0.346, u 1.076), inside the crossbar. | Move 0.090 forward. The ray now passes at (−0.337,1.157). Check legs and footwear separately. |
| Fuel pivot | At the wheel's right edge r +0.045 the ray runs 0.050 from the trim axle, inside its radius. | Lean to (0.050,−0.150,1.655). The distance there becomes 0.068. Moving the right shoulder by the same amount puts the pivot 0.712 away. |

For a first reach check use shoulders at (−0.055, −0.460 / −0.100, 1.445) and a 0.740 straight-line reach. The right shoulder is 0.672 from the COM 1 inner cap and 0.737 from full throttle. Keep the left hand on the wheel. The lowest flap stop (0.764) and fuel pivot (0.789) need a lean. Moving both shoulders 0.080 forward and 0.060 down brings the flap stop to 0.669. Move the eye with the torso and allow a separate head shift. Recheck visibility before acting. Distance alone cannot prove an unobstructed arm path or a comfortable fit.

## Three desk checks from the same seat

These synthetic input traces test the model and view. They prescribe no operating procedure. Use the [50 ms clock](contracts.md#using-the-clock). Keep starting conditions, observed indications and later review distinct.

1. **Cold at West ramp.** Look below the wheel. Find the parking handle, fuel valve, pulled mixture and key, then return to the dark stack. The [disputed lamp check](evidence.md#resolve-a-conflict-without-teaching-a-guess) blocks the lesson start. Omit that lamp. On a separate systems bench apply the [cold cranking inputs](trainer.md#reproduce-the-checks) with the brake set. Main power shows 24 V. Radios stay dark. With neutral wheel, lean forward 0.060 and down 0.060, shift the head right to see the key, hold START with the left hand and keep the right on idle throttle. Release at tick 19 and the start fails. On a fresh trial hold through 20. Check running state, release to RUN, scan the rising tachometer and oil pressure, and distinguish generation at 28 V from avionics power. Interrupting a hold must release it.
2. **Cruise toward Alder Bend.** Override the airborne fixture with fictional working 122.450 on COM 1, MIC 1, volume 35, COM 2 active 119.850 and standby 124.575, no extra monitoring. Keep the left hand flying. Inspect COM 2 with the right. One fine click stages 124.600. Return outside for traffic. Nothing heard on COM 2 yet. Inspect again, transfer and select MON 2. With power and local reception, hear the available part of the broadcast. Check TX 1 and the unchanged working channel. Losing power before transfer leaves the switch positions visible and reception unavailable. Never supply missed words or count a staged channel as a copy.
3. **Traffic ahead on final to 27.** Return to the scan before the response. With the left grip retained, apply the test pitch input and advance the throttle with the right hand. Keep runway edges in sight. Defer the reply while managing flight. No automatic view change, radio handoff, touchdown or new clearance.

   For check 3 start the [air model](trainer.md#move-one-airplane) at (1800,0,60) m in field coordinates, heading 270°T, level wings, calm. Use ready engine and buses, brake released. Set V = 32 m/s, γ = −3°, θ = 4.798631°, trim 0.272006, flaps 20°, P = 0.10 and settled indications. Hold e = 0.40 (pull 0.024 m) and P = 1, other axes neutral. After one step height is **59.916 m**, pitch **5.008°** and the tachometer reads **1,120 rpm** toward 2,550. After 40 steps height is **58.189 m**, γ **+0.121°**. Vertical speed is **+13.6 ft/min** while the lagged instrument still indicates **−241.5 ft/min**. Sample each new vertical velocity then apply the three-second lag. Compare true motion only in review. Do not mark a working instrument failed for this disagreement.

### Before assessing fidelity

Recheck body intersections within 1 mm and sight angles within 0.05° against the actual meshes. Require clear separation for picks. Repeat the three views after zoom, interruption, rotation and 200% text. Inspect dial shadows, lettering, wrist and knee clearance, side-window blind areas, low-eye flare cues and accurate return to the original scan. Open questions include hand size and elbow paths, seat adjustment, light and reflections, readable scales under motion, instrument failure flags and supported NAV sources. Test those with a designer and qualified instructor. A stepped alternative can check state and order. It cannot validate visible reach, motion, actual forces or sight recognition.

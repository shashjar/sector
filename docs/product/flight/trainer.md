# Sector Trainer A

**Simulation · Fictional field · SEC-035 · Configuration A, revision 1 · 24 December 2026**

When the pilot pulls back, the nose should rise, the airspeed should change and the altimeter should eventually follow. A correct radio call does none of those things. This is an original high-wing, fixed tricycle gear, single piston engine trainer with a fixed-pitch propeller. Its dimensions, coefficients, limits and checks are **invented engineering fixtures**. The radio identifier in the [parked exchange](contracts.md#parked-fixture-and-repair) supplies no aircraft data.

Use one load, a level dry surface, daylight and steady horizontal wind at [Alder Bend](field.md). No performance charts, personal profiles, aircraft procedures or operational use. The numbers below test the software. Require [qualified review](evidence.md) of this revision and its presentation **before teaching any values**. Keep the preview gated.

## Build outward from the seat

Use meters. The datum is the point under the seat row, on the ground at rest midway between the main tire contacts. Body coordinates are **(forward, right, up)**. At true heading ψ on level ground the first two axes in east/north coordinates are (sin ψ, cos ψ) and (cos ψ, −sin ψ). Pitch up raises the nose. Right bank lowers the right wing. Rotate every cockpit point and the eye together about the datum. Use the field's full swept rectangle for surface checks even when the nose is raised.

```text
Plan, looking down                           Side, level with the wheels
              nose +2.00                         wing top 2.24
                 ○ +1.60                      ────────────
   −5.40 ┌───────┼───────┐ +5.40                eye • 1.70   shield 1.50
         │   ●  •┼  ●    │ mains at 0        tail ──┼─────╲___ cowl 1.34
         └───────┼───────┘                           ●      ○
            tail −6.20                        ────── 0 ── +1.60 ── ground
```

| Reference | Nominal geometry for the [seated cockpit](../cockpit.md#one-place-to-look-and-reach) |
| --- | --- |
| Structure | 8.20 m long, span 10.80 m. Main contacts (0, ±1.10, 0), nose contact (1.60, 0, 0). Aft tip (−6.20, 0, 1.25). Wing from −1.10 to +0.45 forward, underside 2.02. Cabin sides ±0.62, floor 0.48, ceiling 1.98. |
| View | Left eye (0, −0.28, 1.70). Glare shield lip (0.67, ±0.55, 1.50). Opaque cowling slopes from the lip to (1.60, ±0.38, 1.34), then falls away. Front pillars centered at (0.46, ±0.60), width 0.04, from sill 1.23 to ceiling. |
| Main panel | Front face at forward distance `0.56 + 0.20 × (height − 1.10)`, spanning heights 0.93…1.46. Recess 82 mm instruments 12 mm into 90 mm bezels. Columns at right −0.40, −0.28, −0.16. At 1.37 place airspeed, attitude and altitude. At 1.25 place turn and coordination, heading and vertical speed. |
| Stack | Center at right +0.035, width 0.16. Audio, COM 1/NAV, COM 2, navigator and transponder centered at heights 1.42, 1.35, 1.27, 1.17 and 1.07. Put course deviation at (right −0.16, height 1.13) and engine, fuel and bus indications to the right of the stack. |

**Sight checks.** Looking straight ahead, the centerline is 0.28 m right of the eye. At rest the nose masks the ground up to `1.70 × 1.60 / (1.70 − 1.34) = 7.56 m`, a depression of 12.68°. At the planned stop on Alpha the line is 10 m ahead of the datum. Its ray clears the glare shield by 86 mm and the front of the cowling by 88 mm. At x = 212.2 on Alpha the Charlie sign is 17.77° left, inside a centered 60° horizontal view and clear of the left post at 34.82°. At 4.80° nose up a distant aim point 3° below the horizon is 7.80° below the aircraft axis. Recompute near contact and after head movement. Never draw through the nose or assume the pilot can see the wheels. Recheck label size, parallax, reach and occlusion on device in SEC-102–105.

## Move a control, then check the result

Positive travel is defined from the pilot's seat. Each quantity has one owner on the [50 ms clock](contracts.md#who-can-change-what). Release held inputs on interruption. Keep latched controls where the pilot left them. Track command, physical position, power and indication separately.

| Control and center in meters | Travel and effect |
| --- | --- |
| Yoke (0.33, −0.28, 1.08), width 0.30 | Pull 60 mm for pitch input `e = +1`, push 60 mm for −1. Clockwise 90° commands right roll `a = +1`, opposite −1. Center released axes. Left grip push-to-talk is momentary. |
| Pedals (0.55, −0.39 / −0.17, 0.66) | Right forward 50 mm for right yaw and steering `r = +1`, linked left reverses. Toe travel 0…15° gives 0…1 braking. Use the mean of both toes, or one linked brake input `b`. No differential steering. |
| Parking handle at right −0.18, height 0.99 | Pull 30 mm to latch full braking at rest, push to release. Reject setting while rolling. It holds against limited power only. |
| Throttle and mixture at right −0.08 and +0.005, height 0.99 | Push forward from 0.445 to 0.525 for power demand `P = 0…1`. Mixture has two stops over the same travel, out for cutoff, in for run. No leaning model. |
| Trim (0.23, 0.035, 0.82), flap lever at right +0.105, height 0.99 | Roll the exposed rim down for nose up. One turn each way from center, `t = −1…1`. Flap selector down through 0°, 10°, 20° detents, 20 mm apart. Powered surfaces move at 5°/s toward the setting. Use actual extension `F = degrees/20` for lift and drag. |
| Fuel valve (0.20, 0.08, 0.72), switch row at height 0.99 | Quarter turn clockwise for fuel on. Battery, alternator and avionics rockers at right −0.49, −0.43 and −0.37, up for on. Ignition at −0.28 turns clockwise in 45° steps OFF → RUN → spring START. Release to RUN. |
| Avionics on the stack | Clockwise increases. Outer COM dial steps whole MHz, inner 25 kHz, transfer swaps valid standby and active. Audio has MIC 1/2, monitor toggles and 0…100 volume. Four octal digits and STBY/ON/ALT are independent. NAV standby, transfer and NAV/GPS source select are separate from loading and activating a fictional leg. |

Keep [COM and code rules](../../../lib/practice/avionics.ts). Monitor the selected microphone's receiver. Only its active channel transmits when powered and keyed. Tuning standby or monitoring the other receiver cannot redirect it. Zero volume silences reception without changing transmission. Reject invalid entries. Show invalid guidance until the selected source has a matching, usable local signal or an active valid leg. No autopilot, hidden frequency service, automatic route activation or assumed emergency mode.

## Trace power and indications

The [SEC-051 systems reducer](../../../lib/practice/flight/systems/README.md) uses these **bench conditions**, independent of any checklist. Sample controls at the start of a tick. Account for that interval once, then publish transitions and indications. A suspended tick spends no fuel or charge.

1. **Electrical.** Closing the battery switch connects the main bus to an 8 Ah battery with charge remaining or a healthy selected alternator driven by a running engine. Opening it isolates both. Model 24 V on battery, 28 V generating. On battery draw 4 A plus 6 A for the avionics bus, 4 A during flap travel and 90 A while cranking. A generating alternator covers demand and adds 2 A up to capacity. Integrate amperes × seconds / 3600. Loss of main power stops the flap motor in place and drops the switched avionics bus. The switch itself stays put.
2. **Engine.** A fresh START held with battery power cranks a stopped engine at 240 rpm. Require 20 consecutive powered ticks with fuel available, valve open and mixture at run. Release, power loss or interruption resets the count. After 60 cranking ticks without a start, disengage until released. On success cut the starter automatically. A running engine needs fuel, mixture and ignition in RUN or START. It is independent of the bus. Losing a requirement stops it, closes drive and requires a fresh start. Never auto-restart when a condition returns.
3. **Output.** Running rpm = `750 + 1800P`, fuel flow = `6 + 24P` L/h from one 80 L usable supply. Fueled cranking consumes 6 L/h. Stopped flow and shaft output are zero. Integrate elapsed hours. Never draw below zero. If charge or fuel cannot cover the interval, record depletion at the available fraction and withhold the dependent start or drive. No thermal, propeller inertia, balance or density model.
4. **Indications.** Use `reading += (target − reading) × (1 − exp(−0.05/τ))` with τ in seconds. Initialize settled fixtures at their targets. Preserve the previous sample and time on a scripted freeze. On power loss flag or darken the affected instrument immediately. Never substitute zero for missing data. Restart powered instruments with a one-second unavailable interval, then seed from the new sample. Do not replay missed transmissions.

| Source | Target and lag |
| --- | --- |
| Mechanical | Tachometer rpm, τ 0.4. Oil pressure proxy 50 + 10P psi running, otherwise 0, τ 2. Magnetic compass follows true heading − 3°, τ 0.5. Use shortest angular differences. |
| Pitot and static | Constant-density airspeed in kt, τ 0.5. Use forward air component on the ground and airspeed magnitude aloft. Mark below 10 m/s off scale. Altimeter in ft MSL, τ 0.3, with matched setting. Vertical speed in ft/min, τ 3. No electrical dependency. |
| Main bus | Attitude, magnetic heading and turn rate, τ 0.2. Ball displacement opposite modeled yaw offset, τ 0.4. Fuel liters and actual flap angle, τ 0.5. Bus voltage and alternator warning update on the transition. |
| Avionics bus | Audio, COM, NAV, navigator and transponder. Show committed tuning and selections when available. Invalidate guidance and cancel pending receptions immediately on loss. Retain knob positions and committed channels across an interruption. Discard incomplete digital entries. |

With an idle start from zero pressure, two seconds of a 50 psi target give 31.61 psi. A frozen needle can still disagree after ten seconds. With the main bus isolated at idle, expect the tachometer and pressure to survive while electrical attitude and radios disappear.

## Four starting snapshots

These are independent, paused fixtures with no authority, held inputs or assists. Ground starts face 090°T at West ramp (−600, −260), all wheels down, stationary, parking brake set. Unless changed below, use calm, 29.92 inHg matched, level wings, centered controls and trim, flaps up, idle demand and settled valid indications where available.

| Fixture | Conditions to validate |
| --- | --- |
| Cold | 80 L, 8 Ah, engine stopped. Battery, alternator, avionics, fuel and ignition off. Mixture out. No energized radio. Preflight remains open. |
| Ready | All three switches on, valve open, mixture in, ignition RUN. Idle at 750 rpm, 28 V, 8 Ah, 79.89833 L after the start case below. COM 1 active 121700 kHz, MIC 1, volume 35, other receiver unmonitored. No movement after a readback. |
| Airborne | Over the practice lake (−8, −6 NM), 3000 ft MSL, datum 883.92 m above the field. Keep the ready power sources, release parking brake, all wheels clear. 72 L, P = 0.5, 1650 rpm, heading 000°T, pitch 3°, airspeed 45 m/s, level path. Expect 87.47 kt indicated and 357° magnetic. Radio service and authority require separate evidence. |
| Secured | Cold switch and control positions, 60 L and 7.5 Ah, motor and electrical loads stopped. Require verified parking, all shutdown conditions and a completed, applicable end check. Without the check keep “Shutdown unresolved” even with identical hardware. |

**Reject** the airborne fixture with a powered COM and both buses isolated. A retained frequency is possible. Actual reception is impossible. Reject a parked fixture with a suspended wheel contact or a start already in progress. Keep unavailable data distinct from a known off switch.

**Withhold** the [synthetic checklist conflict](evidence.md#resolve-a-conflict-without-teaching-a-guess). Revision 2 item 4 expects a pre-start lamp. Supplement revision 1 §3 describes configuration B only. Configuration A has no verified lamp check. Do not mark the item complete, illustrate it or teach a dependent start flow. An operator and instructor must resolve applicability. A separate ready radio fixture can proceed.

## Move one airplane

Use 0.3048 m/ft, 1852 m/NM, 3600 s/h and 9.81 m/s² for gravity. Keep full precision through each 0.05 s step. Convert angles for trigonometry, wrap bearings to [0°, 360°) and label true or magnetic.

**Wind.** In east/north/up, let `H(c) = (sin c, cos c, 0)`. Wind **from** w° true at W kt moves at `−H(w) × W × 1852/3600` m/s. Add this vector once to air velocity for ground velocity. Subtract it once for the inverse. Use the ground vector to advance position. At rest keep ground velocity zero, including in wind. A 5 m/s wind from 270°T with 45 m/s level airspeed produces 40 m/s westbound and 50 eastbound. Northbound on heading 000°T it gives (5, 45, 0) m/s, ground track 006.34°T, speed 45.277 m/s. Calm and missing weather are distinct.

**Surface · SEC-055.** See [motion and corner traces](../../../lib/practice/flight/surface/README.md). Let v be forward ground speed in m/s. On level pavement use `dv/dt = 2P − 0.20 − 1.40b` m/s², with P zero for a stopped engine. Parking sets b to 1. Integrate constant acceleration exactly to rest or tick end. Use distance `v Δt + ½ acceleration Δt²` over the moving portion only. Never reverse or pivot at rest. Steering curvature in rad/m is `r / max(20, v²/0.8)` using initial speed. Advance on the resulting circular arc, or straight at zero curvature. The nosewheel angle is arctan(1.60 × curvature). Check the whole sweep including the outside rear corner.

**Air · SEC-058.** See the [bench comparisons and transfer limits](../../../lib/practice/flight/dynamics/README.md). Use a simplified point mass. Airspeed V in m/s follows a path inclined γ above the horizontal at true course χ. Air velocity is `V cos γ H(χ) + (0, 0, V sin γ)`. Bank φ is positive right, pitch θ positive up. Approximate the nose heading as χ plus a rudder offset β. This model relaxes pitch toward a control-dependent angle. It cannot reproduce yoke forces. Compute all rates from the same old sample and advance each state by its rate times the step. Use old ground velocity for position.

```text
α = θ − γ                             angle difference in degrees
s = (V / 45)²
n = s × (α + 5 + 3F) / 8              lift divided by weight
D = 0.40s + 0.60n²/s + 0.35F + 0.04r²  drag acceleration in m/s²
V' = 2P − D − 9.81 sin γ              m/s²
γ' = 9.81 (n cos φ − cos γ) / V       rad/s
χ' = 9.81 n sin φ / (V cos γ) + rπ/120 rad/s
θ' = clamp(3 + 9e + 6t + 1.5(P − 0.5) − θ, −8, +8)  deg/s
φ' = 20a                               deg/s
β' = (3r − β) / 0.5                    deg/s
```

**Between models.** Restrict these transfers to aligned, wings-level motion on 27 in calm or steady headwind. Use ground velocity and measured wind to initialize V, γ and χ. No crosswind wheel model. Keep position, attitude, horizontal ground velocity, controls, fuel and system state continuous. Exchange one snapshot, never an extra motion tick.

- On the departure roll, use **start-of-step** forward airspeed. With flaps up and at least 30 m/s, move pitch toward `9 × max(e, 0)` degrees at up to 5°/s. Otherwise lower toward level. Nose contact ends above zero pitch. At the first tick end with positive pitch and n > 1 at γ = 0 using updated speed and pitch, release the mains. Begin airborne motion at exactly zero height and zero vertical velocity. A clearance alone cannot release the wheels.
- Check for downward intersection on every airborne step. Do not treat zero height with zero or rising vertical velocity at liftoff as contact. On an interrupted departure, record recontact at the intersection and suspend there. No bounce model, automatic retry or progression below pavement. In the calm departure test, centering e immediately after liftoff produces recontact during the third airborne step. Holding e = 1 gives +0.003665 m height after five. Compare signs before rounding.
- On approach keep the airborne model through the flare. Intersect the descending datum with the pavement along that step. Preserve the pre-contact sink rate. For supported contact remove only vertical speed at the surface. Start with mains down, then lower the nose toward zero at 4°/s on released pitch. If contact splits a tick, advance air then surface for the respective fractions. Integrate energy for the combined interval once. A go-around before contact continues in flight from the current state.

## Reproduce the checks

These are independent test vectors. Start rolling tests with the ready engine and parking brake released, airborne tests with the airborne fixture. Override only the stated conditions. Tolerances for the desk calculations are ±0.05 m/s, ±0.10 m, ±0.05°, ±1 rpm, ±0.1 psi, ±0.0001 L or Ah and ±1 tick for sampled physical events. Logic, authority, units and discrete switch transitions must agree exactly. Never use numerical tolerances to count a line as clear.

| Test input | Expected observation |
| --- | --- |
| Cold, battery and alternator selected, fuel valve open, run mixture, START held, avionics off | Tick 19 still cranking. End tick 20 running at 750 rpm with 7.97389 Ah and 79.99833 L. Release, power avionics and idle another 1200 ticks. Recover the ready power and fuel values. Releasing at 19 instead never starts it. |
| At rest on brakes, P = 0.5 | No motion, 1650 rpm and 55 psi target. Full demand against the same brake gives +0.4 m/s². After 2 s the datum has crept 0.80 m. An open checklist cannot hold it. |
| Release brake, P = 0.30 for 10 s, then 0.10 | 20 m and 4 m/s, then steady. Full left gives a 20 m radius and 11.459°/s left. Idle coasting from 4 takes 20 s and 40 m. Full braking at idle takes 2.50 s and 5 m. Five seconds of prior delay adds 20 m. |
| Departure at (860, 0) heading 270°T, full demand, flaps up, e = 1 | From rest, at tick 378 travel 321.489 m, V = 34.02 m/s, θ = 9°, n = 1.000188. With 5 m/s headwind, tick 323 gives 29.07 m/s ground, 34.07 air. For a separate unrotated reject after 20 s in calm, reach 36 m/s over 360 m. Idle full braking adds 405 m. |
| Airborne fixture, 60 s | V = 45 m/s, 2700 m north, no altitude change, fuel used 0.30 L. Reducing P to 0.25 at entry instead yields 43.02 m/s and 2.11 m height loss at 5 s. |
| Same fixture, pull e = ⅓ for 5 s | V = 43.17 m/s, +6.96 m, θ = 5.98°. Replacing that input with t = 0.5 and centered yoke gives the same pitch demand. Releasing the yoke alone with neutral trim changes it. |
| Steady climb, V = 45, γ = 4°, θ = 6.980512°, P = 0.840696, t = 0.578245 | In 60 s gain 188.34 m and cover 2693.42 m horizontally. Vertical speed +618 ft/min. Fuel continues at the new rate. |
| Steady descent, V = 45, γ = −3°, θ = −0.010964°, P = 0.242470, t = −0.437445 | In 60 s lose 141.31 m and cover 2696.30 m horizontally. |
| Level right bank 20°, V = 45, θ = 3.513422°, P = 0.539742, t = 0.075635 | Hold bank with centered roll input. From 350°T reach 035.46°T after 10 s. No altitude change. Check rate independently with `9.81 tan(20°) / 45` rad/s. |
| Flare from (711.498, 0, 2.462709) m at 270°T, V = 32, γ = −3°, θ = 4.798631°, F = 1, t = 0.272006. Set P = 0.10 and e = 0.60. | After 40 steps reach contact near (650, 0, 0). θ = 8.84°, sink 0.91 m/s, V = 29.37 m/s, horizontal ground speed 29.35 m/s. Preserve that horizontal speed. The slow-speed cue should already be active. |
| Separate rollout from (650, 0) at 270°T, 30 m/s, idle | Full braking gives 281.25 m in 18.75 s. Half gives 500 m in 33.33 s. With no braking after 880 m, speed is still √548 = 23.41 m/s. A 20 m Delta turn is unavailable. Keep moving past the exit. |

For a steady case independently solve `n = cos γ / cos φ`, then `2P = D + 9.81 sin γ` and zero pitch rate. Test one uninterrupted run against pause, retry and different frame schedules using the same committed ticks. Compare actual motion with the lagged display separately.

## Know when to stop

These limits bound the approximation. They are neither aircraft limitations nor learner grades.

- Surface speed 0…42 m/s. Airborne V 28…58 m/s, at most 42 with flaps extended. Bank within ±30°, path within ±10°, pitch −8…+14°, α −3…+14°, n 0.2…1.6, altitude at or below 4500 ft MSL and above terrain except at modeled contact. Warn for V ≤ 30 m/s aloft or α ≥ 12°. No stalls, spins, inverted flight, aerobatics or ground effect.
- For first contact require V 28…36 m/s, sink > 0 and ≤ 1.2 m/s, pitch 0…10°, aligned level wings, no lateral drift and both mains on runway pavement. Unsupported contact, tail strike, bounce, runway departure or impossible geometry suspends the exercise. Do not turn a bad contact into a reset or a smooth landing.
- Wind up to 10 m/s, steady only. Suspend affected tasks for missing or changing wind, unmatched pressure, unsupported loading, electrical behavior outside this model, lost required cues or nonfinite inputs. Record the last supported sample, attempted transition, reason and observable evidence. Preserve the option to review, retry or stop. [Instructor and release checks](../flight-verification.md#before-expanding-access) remain open.

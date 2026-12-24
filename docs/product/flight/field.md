# Alder Bend from the left seat

**Simulation · Fictional field · Not for navigation** · SEC-034 · `alder-bend` revision 1 · Original Sector geometry, 24 December 2026

The student should have time to clear 18, see the Charlie sign, notice an amendment and stop before turning. The [original diagram](../taxi.md#original-fixture) supplies the decisions. The distances, signs, trainer envelope and visibility targets below are invented for this exercise. [Instructor and visual review](evidence.md) remain open.

## Read the plan

Use **east x, north y, up z** in meters, origin at the intersection of the runway centerlines. Level field at z = 0, elevation 100 ft MSL (30.48 m). Bearings increase clockwise from north. Variation 3° east, magnetic = true − 3° modulo 360. Keep `09` as an internal designator. Review US marking and spoken conventions separately before showing or voicing a runway number. Use the [parked identities](contracts.md#parked-fixture-and-repair), ATIS 124600, Ground 121700 and Tower 119850 in integer kHz.

```text
North up · connections only                  18
                                             │                    far
                                             │                     │
09 ───────── E ───────── D ──────────────────┼──────────────────── B ─ 27
             │           │                   │                     │
          E clear     D clear                │       c stop       b stop
             │           │                   │         │           │
      ┌──────┴──── F ←───┘                   │         │         run-up
      │                                      │         │           │
      └──── park ── A →──────── west ────────┼── clear ┼─── A ─────┘
                                             │       Charlie
                                             36
```

| Strip | Thresholds and inbound course | Pavement | Protected area, inclusive |
| --- | --- | --- | --- |
| `p27` | 09 (−900, 0) 090°T / 087°M, 27 (+900, 0) 270°T / 267°M | 1800 × 30 m | x −960…960, y −60…60 |
| `p18` | 18 (0, +600) 180°T / 177°M, 36 (0, −600) 000°T / 357°M | 1200 × 24 m | x −60…60, y −660…660 |

Each reciprocal differs by 180°. The strips share a 24 × 30 m paved intersection. **Test both protected areas** where they overlap. During a westbound 27 roll, the footprint touches `p18` at x = 62 and clears it only at x < −66.2. Occupancy here matters to traffic on 18. Passage on an authorized 27 departure or landing roll follows that runway through the intersection. It does not consume or confer a taxi crossing at Alpha. Keep actual occupancy, controller authority, air/ground status and the pilot's traffic report separate. A missing occupancy observation cannot establish a clear runway.

For a 440 × 300 north-up drawing use `(220 + x/5, 150 − y/5)`. Scale both axes together. A 100 m bar spans 20 units. Thresholds of 09 and 27 plot at (40,150) and (400,150), Alpha at row 202, the near 27 hold at row 162. Zoom the decision area for reading signs. Never infer occupancy from screen coordinates.

## Follow a route

Coordinates below describe the ground point under the seat. The trainer extends 2 m ahead, 6.2 m behind and 5.4 m either side. Sweep this oriented rectangle continuously between samples. Touching the boundary is unresolved for review. The full footprint must pass beyond it to count as clear. Center taxiways on the paths below, 16 m wide including around **20 m radius** turns. A right angle consumes 20 m of each straight and adds a 31.416 m arc. The outside rear corner sweeps a radius of √(25.4² + 6.2²) = 26.146 m, within the 28 m outer pavement radius.

| Stable link | Path and decision |
| --- | --- |
| `a1` | Start `park` (−600, −260), facing east. Follow Alpha to `west` (−70, −260). Here the nose is 8 m short of `a18w`, the x = −60 hold. End the amended [G2 route](../radio.md#pressure-tests-for-the-longer-drill) here. |
| `x18` | From `west` cross 18 to `clear` (+70, −260). Test explicit crossing authority separately from physical access. The far boundary `a18e` is x = +60. |
| `fork` | From `clear` travel east to `east` (280, −260), the Charlie turn tangent. This extra segment separates the old diagram's exit and decision. |
| `c1` | On the separate Charlie amendment, turn left around (280, −240), then north on x = 300 to `c` (300, −70). End for review before `c27` at y = −60. No continuation to Bravo. |
| `a2`, `b1` | Continue east to `corner` (860, −260), then left around (860, −240) and north on Bravo at x = 880. The widened run-up pad spans x 856…904, y −190…−120, with stop `runup` (880, −150). Continue when resolved to `b` (880, −70). Nose at y = −68, 8 m short of `b27` at y = −60. |
| `x27` | Straight across from `b` to `far` (880, 100), far line `b09` at y = 60. Physically possible, outside G1. Preserve this wrong choice. |
| `line27` | With separate Tower authority enter from `b` to (880, −20). Turn left around (860, −20) to align west at (860, 0). Outer x ≤ 886.146. There are 1760 m to the opposite end from the reference, 1758 m from the nose. Lining up grants no takeoff. |

Draw transverse holds at those named boundaries. On A place the runway signs at (−60, −246) facing west and (+60, −274) facing east. On C and B put the near runway signs 14 m west of the centerline facing south. At `b09` put the sign 14 m east of the centerline facing north. Keep sign IDs tied to their holds. Identify both intersecting runway ends in pilot-relative order. Review actual legends, marking faces and sight lines with an instructor. Use an A location panel and C left arrow at (255, −246), B left arrow at (835, −246), facing west.

### Check the stopping room

- At 4 m/s from `west`, 0.20 m per 50 ms tick, the nose first touches `a18w` after 40 ticks. After 681 the tail is exactly on `a18e`. Tick 682 clears it at x = 66.4. For the separate [blocked case](contracts.md#a-blocked-amendment-at-the-line) at 2 m/s, start tick 598 at x = −62.20. At 600 the nose reaches −60.
- Trigger the Charlie amendment at x = 100 after verified clearance. The turn starts 180 m ahead. Allow 5 s to notice, then model 1.6 m/s² braking. Distance = 20 + 4²/(2 × 1.6) = 25 m. Allow one extra tick for sampling. The nose reaches at most x = 127.2. Trigger the earlier G2 variant separately at x = −180. With the same braking budget, 110 m is available to reach the planned stop at `west`.
- **First Charlie sighting.** Eye at (x, −259.72, 1.70), sign center z = 0.85, board 4 m wide with 0.70 m letters. Use an unobstructed 45 m slant range as the first *candidate* for reading. That gives x = 255 − √(45² − 13.72² − 0.85²) ≈ 212.15, or 212.2 sampled, 17.8° left. Even waiting until then leaves 40.6 m beyond the stopped nose before `east`. The full board leaves a centered 60° horizontal view near x = 227.77. At first sight the letter height projects to about 18 CSS px at width 1280 and only 4.5 at 320. Verify pixels, occlusion, contrast and time on device. Allow a steady closer look or pause for [text steps](experience.md#walk-the-frames-without-a-mouse). Withhold visual assessment if the cue is unreadable.
- Check total centerline lengths from `park`. Bravo hold is 1460 + 31.416 + 170 = 1661.416 m. Charlie hold is 880 + 31.416 + 170 = 1081.416 m.

## Land and return by a different route

If traffic occupies 27 on approach, the go-around branch continues in flight. No exit activates. For a landed, westbound aircraft, the following are distinct connected alternatives. Check actual position, speed and steering before taking an exit. Never turn automatically or reverse to a missed exit.

1. Let **X** be −250 for Delta (`d27`) or −600 for Echo (`e27`). Place the exit arrow at (X + 65, −24) facing east. From touchdown at (650, 0), the turn starts at (X + 20, 0), after **880 m or 1230 m**. If Delta is missed, continue 350 m farther west. If both are missed, end the modeled route unresolved.
2. Turn left around (X + 20, −20) to face south. The hold boundary is y = −60, with a runway sign 14 m west facing south and its reverse marking the protected side. At y = −59 the nose has passed but the tail is still at −52.8. At `dClear` or `eClear` (X, −80) the tail is at −73.8. Stop here for the handoff and new parking route.
3. On `dF` or `eF` continue south to (X, −120), turn right around (X − 20, −120) and join Foxtrot westbound at (X − 20, −140). From Delta alone take `fDE` west 350 m to the Echo merge (−620, −140). Keep the actual exit in the record.
4. Follow `fHome` to (−720, −140), left around (−720, −160), south on x = −740 to y = −240, then left around (−720, −240) and east to `park`. Both traces total 1755.664 m from touchdown, with different distances on the runway. Neither crosses 18 again. Removing `eF` strands the missed-exit case and must fail validation.

In the assisted parking exercise both routes pause on Foxtrot at (−640, −140), 20 m west of the Echo merge. An amendment can withdraw the original stand here. Hold through a blocked call. Once received and read back, the alternate route uses the same turns and stops at (−624, −260) on the West apron, 24 m before the original spot. Distance from the nominal touchdown is 1731.664 m. Reaching that spot leaves the full `fHome` link incomplete.

## Look outside

**Daylight, Runway 27 only.** Left traffic south, pattern 1100 ft MSL. Downwind heads east along y = −1852. Use the midpoint (0, −1852) and abeam 27 (900, −1852) as reporting points. At midpoint the threshold bears 025.92°T, 64.08° left. Base heads north, final west. From (3700, 0) the threshold is 2800 m ahead at 270°T. At the threshold the opposite end remains at 270°T. A go-around requires a fresh entry from actual position. These cues establish no required track or spacing.

| Landmark or report | Position in NM east, north from origin | Range and bearing from origin |
| --- | --- | --- |
| `bridge` · outbound river crossing | −5, 0 | 5 NM, 270°T / 267°M |
| `dam` · practice lake | −8, −6 | 10 NM, 233.13°T / 230.13°M |
| `quarry` · inbound report | −3, −4 | 5 NM, 216.87°T / 213.87°M |

Use 1852 m/NM. From quarry the midpoint is 3 NM east and 3 north, bearing 045°T / 042°M. The practice area covers x −12…−6 NM, y −8…−2 NM, 2000…4500 ft MSL. A fictional shelf overlaps x −12…−10 NM, y −6…−2 NM from 3500 to 4500 ft MSL inclusive. At (−10, −4), 3499 ft is below it. At 3500 ft flag the boundary. Keep terrain level except a conical ridge centered (−13, −5) NM, 1 NM radius and 1000 ft MSL peak.

Place the windsock at (180, −160) **meters**, bearing 082.69°T from `park`. Wind from 270°T extends it east. Show calm separately from unavailable wind. A hangar spans x −520…−460, y −360…−300, height 8 m. From the parked eye to a shed marker at (−360, −380, 4), the ray crosses x = −500 at y ≈ −309.84, z ≈ 2.66 inside the hangar. Looking right cannot reveal the shed there. Check cockpit posts, cowling, traffic and changed eye position separately before relying on any cue.

### Reproduce the geometry check

Starting on the headings above, integrate the seat path in increments ≤ 0.10 m. For each arc change heading by the signed step distance divided by the 20 m radius (result in radians) and use the midpoint heading for translation. Rotate the four envelope corners with each heading. Both outbound stops, lineup and both paths home landed within 0.001 m of their analytical endpoints in this desk check. Peak x on lineup was 886.146 m. Direct distance sampling in 0.20 m steps found the first eligible Charlie view at 212.2 m. Sampling checks the construction only. Use swept boundaries and explicit tolerances in the simulator.

## Open the modeled route

[The lesson data](../../../lib/practice/flight/fixtures/localLesson/index.ts) names the seven ground paths and their checkpoint IDs. Keep `x18` and `fork` separate. The Charlie trace includes the earlier crossing in its history. The change at the fork cannot grant that crossing again.

Run [`loadScenario(localLesson)`](../../../lib/practice/flight/scenario/index.ts) before opening the complete flight. Use the returned lesson, field and trainer only after a successful result. A failure carries a path, diagnostic and safe return to Practice. Keep the error for the author. Do not load a different flight. The version 1 manifest supports only the listed daylight, calm conditions and a parked, unassigned start. A route lists physical options. It provides no controller authority.

## Read the windsock and copy the report

[SEC-039 weather](../../../lib/practice/flight/weather/index.ts) uses the same tick and observation for the view, simulated ATIS and wind vector. An authored change to any field, including a loss or notice, needs a new issue. Reissuing an identical observation also advances the letter. Playing it back, retuning or letting time pass does not. Keep the issue received at the start of a copy alongside the pilot’s exact notes.

- **Direction.** Wind is *from* true north clockwise. The simulated broadcast subtracts 3° east variation and rounds to the nearest 10° magnetic, using 360 for north. The sock extends downwind. A 10 kt wind from north contributes 5.144 m/s south. With airspeed 45 m/s and wind 5 m/s from west, flying west gives 40 m/s over the ground and flying east gives 50 m/s.
- **Sight.** Use slant range in statute miles and one daylight layer. Broken and overcast bases in feet AGL make an opaque ceiling. Add the field’s 100 ft to express it in feet MSL. At the matching inHg setting the altimeter at ground level reads 100 ft. Missing data and mismatched settings give no inferred reading. Night is unsupported.
- **Revision.** In the [changing fixture](../../../lib/practice/flight/weather/fixtures.ts), tick 19 still gives Alpha at 2359Z, calm, 10 SM, 29.92. At tick 20 the next UTC day begins with Bravo at 0000Z, 278° true at 12 gusting 18 kt (280° magnetic), 6 SM, broken at 2,200 ft AGL, 30.02 and a bird notice. The sock points 098° true. A half-written copy of Alpha stays with Alpha.

These are practice conventions. Only calm starts the complete lesson. The other fixtures exercise individual components. A wind change, gust, missing wind or speed over 10 m/s suspends the steady airborne model. Wind alignment alone cannot select a runway or authorize movement.

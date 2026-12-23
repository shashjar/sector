# Where does my taxi route end?

**SEC-008 · Specification complete · Integrated preview · Instructor review pending** · Baseline `2aeebe6`

A student can repeat the words and still draw the line through the wrong runway. At a fictional field, trace one route from parking, mark a stop and explain the two runway encounters.

**Scope.** [SEC-009 and SEC-010](../agents/queue.md#sec-009-validate-a-scripted-taxi-route) cover the validator and diagram independently. SEC-011 connects them in a review build at `/practice/taxi`. Keep the exercise unavailable in normal builds until instructor review. Defer amendments, progressive instructions, speech, scoring, real airports and saved attempts.

## Run a local review

Set `SECTOR_TAXI_PREVIEW=1` before building. Keep the same setting for [browser tests](../../tests/taxi.spec.ts). The Practice link and route use the same server-side setting. Rebuild without it to check the default 404 and hidden link. The flag is for review only.

```sh
SECTOR_TAXI_PREVIEW=1 npm run build
SECTOR_TAXI_PREVIEW=1 npm run test:browser -- tests/taxi.spec.ts tests/practice-home.spec.ts tests/practice.spec.ts
```

## Walk through the exercise

1. **Enter.** In [Flight practice](../../app/practice/page.tsx) → Skills & review, choose **Taxi route**. Use “Trace a fictional taxi instruction and mark where you’d stop.” Keep **← All practice** and **Simulation** visible throughout. Label the drawing **Fictional field · Schematic · Not for navigation**. The tower is open. The learner starts at West ramp.
2. **Read.** Label the scripted excerpt **Simulated Ground**. Keep the exact text above the exercise. Ask “Which way would you trace from the ramp? Mark where you’d stop.” Offer a compact key for A · Alpha, B · Bravo and C · Charlie. Show every physical choice, including runway crossings, without highlighting the expected path.
3. **Trace.** Tap a segment or choose its named button to add one edge. Give each crossing its own choice, such as **Trace across Runway 18 on Alpha**. Never extend through a runway as a side effect of selecting a taxiway. Update **Your route** and show the endpoint. No aircraft motion or instruction to proceed.
4. **Mark and edit.** After any segment, **Mark stop here** places a square at the endpoint and ends this trace. **Undo** removes one action, including just the stop when present. **Reset** clears the trace after confirmation. Escape or Cancel preserves it and returns focus. Ignore taps away from an available segment.
5. **Compare.** With nothing drawn, announce “Choose a segment from West ramp first,” focus the choices and stay in edit mode. Accept any nonempty trace, including one without a stop. Freeze the attempt. Focus the feedback heading, show **Your route** before **Scripted route** and explain the first difference in words. Ask “Which words changed what you drew at each runway? Discuss with your instructor.” A match means agreement with this script only.
6. **Try again** clears both lines, the stop, feedback and announcements. Return focus to the first choice with the same excerpt. **All practice** exits from either phase. Disclose “This exercise stays in this tab. Leaving clears your work.” A fresh visit starts at West ramp.

### Layout and input

| Surface | Behavior |
| --- | --- |
| Desktop | Put the diagram beside a single column with current position, available choices, ordered route and controls. Replace choices with feedback on comparison. |
| 320 × 600 and larger phones | Use the [avionics header and scroll pane](../../app/practice/avionics/Avionics.tsx). Stack excerpt, full-width diagram, choices, edits, ordered route and Compare. Wrap labels, allow vertical scrolling and keep controls in flow. Use buttons at least 44 CSS px tall. Where adjacent SVG targets would overlap, use the named buttons. |
| Keyboard and screen reader | Tab to native buttons. Enter or Space adds a choice. When the selected button disappears, focus the persistent current-position heading before the next group. Announce updates once. Label every option by taxiway, destination and any crossing. Describe the field in text. List actions in order. Keep a visible focus ring, including on Undo and retry. |

Borrow [PatternSketch](../../components/practice/Pattern.tsx)'s solid amber attempt and dashed reference. Draw a wider solid line behind the dashed one where they coincide. Number the actions in the text lists and label stop symbols. Before comparison, omit the reference overlay, reference list and feedback from the DOM and accessible names. Derive choices from the graph alone, never the answer. Display no correctness cues during editing.

## One shared contract

- **SEC-009** exports the types, `field`, `clearance` and `compareTaxi` from [the validator](../../lib/practice/taxi/index.ts). Run `npm test -- lib/practice/taxi` for [both examples and failure cases](../../lib/practice/taxi/index.test.ts). The comparison uses the scripted actions. It does not interpret the excerpt. For this field an outgoing crossing identifies the departure holding point. A future script ending at a hold without a crossing edge will need explicit holding-point data.
- **SEC-010** provides [Diagram](../../app/practice/taxi/Diagram.tsx) and [EditControls and Routes](../../app/practice/taxi/controls.tsx). Pass the same `TraceProps` to Diagram and Routes. Mount EditControls only in edit mode with `undo`, `reset` and a `firstChoice` ref for focus. Replace the attempt array on every edit. A dot marks the endpoint, a square marks an explicit stop and a hollow square shows the scripted stop in review. Only render the specified field and connected traces. The temporary harness is excluded from the app.
- **SEC-011** uses the validator types. [TaxiPractice](../../app/practice/taxi/TaxiPractice.tsx) owns the attempt, undo/reset, comparison and reveal state. Its explanations are specific to the one scripted route. Review them together with the scenario if the route changes.

```ts
export type Point = readonly [number, number]
export type Runway = "18" | "27"
export type Place = Readonly<{ id: string, label: string, xy: Point }>
export type Edge = Readonly<{
  id: string, from: string, to: string, via: "Alpha" | "Bravo" | "Charlie",
  crosses?: Runway
}>
export type Field = Readonly<{
  start: string, places: readonly Place[], edges: readonly Edge[]
}>
export type Action =
  | { readonly kind: "trace", readonly edge: string }
  | { readonly kind: "stop", readonly at: string }
export type Attempt = readonly Action[]
export type Clearance = Readonly<{
  excerpt: string, departure: Runway, reference: Attempt
}>
export type Feedback =
  | { kind: "empty" }
  | { kind: "match" }
  | { kind: "uncertain", reason: "scenario" | "attempt" }
  | { kind: "difference", index: number,
      reason: "partial" | "missing-stop" | "early-stop" | "omitted-segment"
            | "turn" | "unscripted-crossing" }
export declare function compareTaxi(
  field: Field, clearance: Clearance, attempt: Attempt
): Feedback

export type TraceProps = Readonly<{
  field: Field, attempt: Attempt
} & (
  | { phase: "edit", append: (action: Action) => void }
  | { phase: "review", reference: Attempt }
)>
```

### Original fixture

The drawing starts at the lower left. The letters label taxiways. Vertical and horizontal double lines mark runways.

```text
                         18                  far
                         ║                    │ B
09 ══════════════════════╬════════════════════╪══ 27
                         ║         c          b
                         ║         │ C        │ B
West ramp ── A ── west ──╫── A ── east ── A ─ corner
                         36
```

Use invented SVG units in a 480 × 360 view box. Draw Runway 18/36 vertically at x = 220 and 09/27 horizontally at y = 100. Label 18 at the top and 27 on the right. Draw the near holding marks **between** each approach point and its runway, leaving the stop marker entirely on the approach side. Show the far markings too. No map tiles, geographic coordinates, copied airport artwork or KSQL data.

```ts
export const field: Field = {
  start: "park",
  places: [
    { id: "park", label: "West ramp", xy: [40, 280] },
    { id: "west", label: "Alpha west of 18", xy: [152, 280] },
    { id: "east", label: "Alpha east of 18 at Charlie", xy: [288, 280] },
    { id: "corner", label: "Alpha at Bravo", xy: [396, 280] },
    { id: "c", label: "Charlie before 27", xy: [288, 164] },
    { id: "b", label: "Bravo before 27", xy: [396, 164] },
    { id: "far", label: "Bravo beyond 27", xy: [396, 36] },
  ],
  edges: [
    { id: "a1", from: "park", to: "west", via: "Alpha" },
    { id: "x18", from: "west", to: "east", via: "Alpha", crosses: "18" },
    { id: "a2", from: "east", to: "corner", via: "Alpha" },
    { id: "c1", from: "east", to: "c", via: "Charlie" },
    { id: "b1", from: "corner", to: "b", via: "Bravo" },
    { id: "x27", from: "b", to: "far", via: "Bravo", crosses: "27" },
  ],
}

const trace = (edge: string): Action => ({ kind: "trace", edge })
const stop = (at: string): Action => ({ kind: "stop", at })

export const clearance: Clearance = {
  excerpt: "Runway two seven, taxi via Alpha, Bravo. Cross Runway one eight at Alpha.",
  departure: "27",
  reference: [trace("a1"), trace("x18"), trace("a2"), trace("b1"), stop("b")],
}
```

The fragment omits callsign and readback assessment. The directed graph models forward choices for this problem only. Show both branches from the start, including the option to trace beyond Bravo’s holding position.

### Comparison and examples

Compare action kind and ID in order, without mutating inputs. The reference explicitly lists the only scripted crossing and a terminal stop. Never infer an allowed crossing from the departure runway or graph connectivity.

1. Return `uncertain / scenario` for duplicate IDs within a collection, indistinguishable outgoing choices, unresolved endpoints, a disconnected reference, a reference crossing its departure runway or a missing/misplaced terminal stop. A valid field and empty attempt give `empty`.
2. Compare from `start` and return at the first difference. Unknown IDs, impossible stops and disconnected jumps give `uncertain / attempt`. An exception is a jump directly to a later reference edge after a matching prefix. Report `omitted-segment` at the gap. Never fill it in. Any action following an otherwise matching terminal stop gives `uncertain / attempt`.
3. A connected unlisted crossing gives `unscripted-crossing` even if a stop was expected. Otherwise classify a stop as `early-stop` and another edge as `turn`. If the attempt ends on a matching prefix, use `missing-stop` when only the final mark remains, otherwise `partial`. The zero-based index points to the first difference or first absent action. Show step numbers starting at one. Exact agreement yields `match`. For uncertainty, replace the exercise with a neutral message and offer reset or instructor review. Withhold judgment and the answer.

```ts
const examples: readonly { attempt: Attempt, expected: Feedback }[] = [
  {
    attempt: [trace("a1"), trace("x18"), trace("a2"), trace("b1"), stop("b")],
    expected: { kind: "match" },
  },
  {
    attempt: [trace("a1"), trace("x18"), trace("a2"), trace("b1"), trace("x27")],
    expected: { kind: "difference", index: 4, reason: "unscripted-crossing" },
  },
]
```

- **First trace.** “Your line matches this script. You marked the crossing of 18 on Alpha and stopped on Bravo before 27.”
- **Second trace.** “At step 5 your line crosses 27. The excerpt names a crossing of 18 only. The example ends on Bravo before 27.” Show both lists and lines. **Try again** must remove this explanation.
- Additional checks for SEC-009 include `a1` alone (partial at 1), `a1 → a2` (omitted segment at 1), `a1 → x18 → c1` (turn at 2), stopping at `west` after `a1` (early stop at 1), and the first four traces without a marker (missing stop at 4). A stop is a drawing choice. Avoid inferring that a real pause for safety is a mistake.

## Release checks

- **Instructional review pending.** For this U.S. towered simulation, the [FAA AIM, Change 3, effective July 9, 2026](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/index.html), [§4-3-18](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap4_section_3.html) distinguishes explicit runway crossing permission from the taxi route to an assigned departure runway. [§2-3-5](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_3.html) describes holding position markings. Show these references with the explanation. Before release, have an instructor verify the excerpt, drawing, stopping positions and both feedback examples against the applicable edition. Keep the exercise separate from any operational clearance or readiness decision.
- **Compatibility.** [KSQL taxi](../../lib/practice/lesson.ts) is a spoken response. Its pattern drawing uses pixel strokes. The [saved timeline](../../lib/practice/timeline.ts) validates strict historical snapshots. Leave all three unchanged. Describe KSQL as “sketch the pattern” when updating its current taxi claim. Keep taxi attempts in memory. No URL state, saved records, microphone, model calls, live sources or new [analytics entry](../../lib/pageView.ts). Document that opening a source link contacts its publisher.
- **Proof.** Run focused validator and existing timeline tests. In [Practice navigation](../../tests/practice-home.spec.ts) and a taxi browser spec, cover entry, empty compare, both examples, Undo, reset/cancel, repeat and exit/re-entry. Exercise keyboard and touch at desktop and 320 px, check focus, overflow and pre-reveal accessibility, and capture both sizes with synthetic inputs. Assert unchanged storage and no API or external requests while tracing. Run [completion checks](../testing.md) on the integrated diff.

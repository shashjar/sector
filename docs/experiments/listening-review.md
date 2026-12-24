# Blinded listening review

SEC-002 · 24 December 2026 · Sector `f8b9835` · **Worksheet and synthetic arithmetic only.** No listening, reviewer contact, collection, relabeling, provider requests or spend.

Can two listeners agree on an instruction while leaving the aircraft unresolved? Decide aircraft, runway and controller action independently.

## Reviewer copy

Give each listener **only the first block** with a local audio player. Release the second block and the frozen candidate list only after the first pass is locked for the batch. Keep all other sections with the coordinator.

```text
PASS 1     Words alone
Packet ______  Clip ______  Listener code ______  Turn ____  Seconds ____ to ____

Work alone. Replay as needed. Use one sheet per turn or one for silence.
Mark one choice per field and all flags that apply. Use […] at cut edges,
[?] for unheard words and — where a field cannot apply. Keep words as
heard. Avoid traffic, diagrams and transcripts. Identify roles and
aircraft only, never people.

Role       controller / aircraft / unknown       Reason __________________
Words      ______________________________________________________________
           ______________________________________________________________
Flags      start cut / end cut / overlap / noise / none

Aircraft to or from this turn (exclude traffic merely mentioned)
Phrase     __________________  full / intact abbreviation / cut fragment
                              / absent / unintelligible / uncertain
Runway     exact words __________________  number ____  side L / C / R
           / no side spoken / side unclear / no runway / unintelligible
Action     exact words _________________________________________________
           controller instruction / pilot readback / report or readiness
           / question / cancelled or corrected / none / unclear
What could change your answer? _________________________________________

Absent means enough was audible to rule the item out. If noise or a cut
could hide it, say so. Do not fill a gap from expectation. Review each
line, then seal this copy. A blank is unfinished.
```

```text
PASS 2     Candidate comparison
Packet ______  Clip ______  Listener code ______  Turn ____  List code _____

Keep pass 1 unchanged. Which entries fit the recorded words?
Entry codes, including alternatives _____________________________________
Identifiable on list / identifiable but missing from list
/ one suffix fit only / shared suffix / no aircraft to link
/ unclear / list unavailable
Supporting words and contrary evidence __________________________________
If only a suffix survives, preserve it even when one candidate fits.
Leave any need for another call open for adjudication. Seal independently.
```

## Coordinator only · withhold from reviewers

For an authorized local study, shuffle opaque clip codes. Keep filenames, hashes, split, airport, candidate revision, credits and license in a private codebook. Hide player hints, prior labels, transcripts, model output and other decisions. Pass 2 adds only entry codes and frozen callsigns in neutral order. Keep original forms, voices, identifiers and tracks local and out of the repository and issue.

- **Existing KAGC.** Separate the [23 and 53 excerpts](../../scripts/speech/follow-up.md#reproduction-and-limits) from CMU AirLab’s TartanAviation via twangodev, CC BY 4.0. Original clip lists may include later aircraft. Preserve them. Compare the sealed second opinion with the [provisional notes](../../scripts/speech/radio.ts) separately from any two-listener agreement. Historical notes lack full forms and repeated passes by one person remain one opinion.
- **Proposed KBTP.** Follow the [airport split and timing rules](airport-sources.md#one-feasibility-test). Keep calibration out of the held-out count. Use the last valid ping at or before clip end, age under 30 seconds, with the stated filters. Preserve missing traffic. These non-towered position reports cannot establish tower-action or parallel-runway performance.

### Private adjudication key

Use one row per clip and field. Compare sealed observations, replay disputed spans and record what resolved them. Only adjudication may use previously reserved context. Never settle a conflict by repeated votes, candidate proximity or a model guess.

```text
Packet ____  Clip ____  List ____  Field ____  Adjudicator ____
A decision ____  turn & seconds ____    B decision ____  turn & seconds ____
Difference ____  Context & offsets ____  Final value, null or skip ____
Evidence or reason for exclusion ____   Locked on ____
```

| Field | Positive | Negative control (`null`) | Exclude only this field (`"skip"`) |
| --- | --- | --- | --- |
| Aircraft link | One supported to/from identity, exactly as listed. Abbreviations and surviving suffixes need a corroborating full call in the same exchange. | Clearly no to/from identifier spoken, or an identifiable aircraft absent from a verified list. Count these separately. | Unintelligible, unresolved identity, unsupported suffix, conflicting candidates or required list unavailable. |
| Runway | One supported designator, retaining L, C or R. An unsided runway needs evidence that no side is required. | No runway mentioned. | Unresolved number or side. Retain an agreed number in the notes without scoring a partial designator. |
| Controller action | Explicit controller issue of landing clearance, takeoff clearance, line up and wait, or hold short. | Pilot readback, readiness, request, report or no such issue. | Speaker role affects the decision and remains unclear, or wording, correction or cancellation is unresolved. |

Keep an agreed action even if the aircraft is disputed. Unresolved shared suffixes stay excluded here. Scripted no-link controls keep their own key. Retain all spans across turns. If distinct targets cannot fit one value, exclude that field. In `radioLabels` an omitted runway or action defaults to `null`. Make exclusions explicit in the private copy. Leave the original key unchanged.

## Count before comparing systems

Report incomplete pairs per field over all sampled clips. Before adjudication, count exact agreements, differences and indeterminate pairs over complete pairs. If either answer is unknown, the pair is indeterminate. Freeze the adjudicated key before inspecting results.

Use the [grounded fields](../../lib/grounding.ts) and [current scorer](../../scripts/speech/evaluate.ts). Count each clip once per field across all turns. Take only `matched` callsigns, nonempty instruction runways and instruction types `landing_clearance`, `takeoff_clearance`, `line_up_and_wait` and `hold_short`. Ignore one leading runway zero. Preserve sides. A reported clearance on a pilot readback counts as an error even if the output calls the speaker an aircraft.

- For each field, positives + controls + exclusions must equal the sample size. List reasons for exclusions. Report zero denominators as unavailable.
- On positives, one distinct correct value earns credit. Empty output is withheld, including a low-confidence link alone. Any other nonempty set is wrong, even with the right value alongside. Report each count over positives.
- On controls, any value is a false positive. Report over controls. Track empty transcripts and failed matches separately. Reject missing or mismatched records. Never reduce the denominator to successful requests.
- Report exact, changed and missing designators over sided positives. Inspect side swaps separately from lost sides and wrong numbers. Report invented sides over unsided positives. The hold-short subset excludes disputed actions and treats other resolved actions as controls.

## Desk check · two fictional disagreements

**A. Disputed identity.** In a hypothetical cut of `hold`, one listener writes “three four Sierra Papa” and another “two four Sierra Papa”. Both hear a controller say “hold short of runway one two”. The readings fit N734SP and N124SP respectively. No full call resolves them. Keep runway and action.

**B. Disputed side and role.** In a hypothetical variant of `side`, both write “United thirteen thirty four”. One hears a controller clearing 28R for landing. The other hears an aircraft repeating 28L. Retain the aircraft link. Exclude the runway and action, including the hold-short comparison.

Use the [clean synthetic cases](../../scripts/speech/corpus.ts) and [candidate lists](../../scripts/speech/cases.ts) with only the indicated fields masked in memory. The last four rows are arithmetic controls. Entries are link / runway / action. A dash means a negative reference or no emitted value. The outputs are invented.

| Case | Reference | Hypothetical output |
| --- | --- | --- |
| A · hold | skip / 12 / hold short | — / 12 / hold short |
| B · side | UAL1334 / skip / skip | low confidence UAL1334 / 28L / landing |
| outside | — / 28L / landing | UAL1335 / 28R / landing |
| readback | DAL452 / 28L / — | DAL452 / 28L / landing |
| no-identifier | — / — / — | — / — / — |
| leading-zero | AAL816 / 01R / line up and wait | UAL1334 / 1R / — |

| Field | Correct / positive | Wrong / positive | Withheld / positive | False / controls | Excluded / all |
| --- | ---: | ---: | ---: | ---: | ---: |
| Link | 1/3 | 1/3 | 1/3 | 1/2 | 1/6 |
| Runway | 3/4 | 1/4 | 0/4 | 0/1 | 1/6 |
| Action | 2/3 | 0/3 | 1/3 | 1/2 | 1/6 |
| Hold short | 1/1 | 0/1 | 0/1 | 0/4 | 1/6 |

In `outside`, United 1336 is missing from the list. Linking United 1335 gives one false link across two controls. The readback contributes a false clearance. Of three sided positives, two match, one swaps L for R and none loses its side. The one unsided positive gains no side. The skip in B contributes to neither side count.

Checked by hand and with Node 22.24.0 using schema-valid synthetic turns and `evaluate`. Changing only outputs under A’s identity mask or B’s two masks left every total unchanged. Adding the right aircraft alongside the wrong one in the final row still counted as wrong. These checks exercise the rubric only. Independent human review remains outstanding.

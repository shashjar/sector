# Three lost aircraft links

SEC-004 · 24 December 2026 · Sector `55bf09c` · Existing evidence only. No audio, model requests, spending or setting changes.

**Keep the 0.75 threshold.** The [same-transcript comparison](../../scripts/speech/follow-up.md#same-speech-different-matcher) places all three losses at the confidence check. The available evidence cannot establish that accepting the tentative matches would have restored the right links.

## Where the paths diverge

Haiku 4.5 and 5.5 received the same saved GPT-4o Transcribe text and traffic per clip. The follow-up reports three formerly correct links withheld for low confidence. All three [provisional labels](../../scripts/speech/radio.ts) are positives in the additional KAGC set. Group letters indicate equal reference callsigns within these rows only.

| Row | Reference group | Reported 4.5 → 5.5 | Still unknown |
| --- | --- | --- | --- |
| 16006 | A | Correct → low confidence | Whether the tentative identity equals A |
| 16008 | A | Correct → low confidence | Whether 5.5 chose A or a different mention in this clip |
| 180021 | B | Correct → low confidence | Whether the tentative identity equals B |

The first two rows share a label. Treat them as two clips, without assuming two different aircraft, independent speakers or even one exchange.

1. **Speech and traffic.** A correct 4.5 link requires enough quoted text to support the reference and a matching entry in the supplied list. A wholly missing identifier or missing reference candidate cannot explain the *difference* if the published pairing holds. The words could still be partial and the parent-wide list could include later aircraft.
2. **Matching.** The [verifier](../../app/api/ground/verify.ts) locates the quote, checks spoken forms and tests competing identities before confidence. If the report’s wording denotes `low_confidence`, a supported, unambiguous proposal scored below 0.75. That proposal may identify another aircraft mentioned in the same turn. The first **reported** uncertainty is confidence. An earlier change in selected turn, quote or proposed identity remains possible.
3. **Scoring.** The [scorer](../../scripts/speech/evaluate.ts) takes only `matched` callsigns across all turns. One distinct correct value earns credit. An empty set withholds. Any other nonempty set is wrong. A tentative callsign can survive in a turn without earning a link.

## Counts and limits

| Cohort | Clips | Reference links | No-link controls | Excluded links |
| --- | ---: | ---: | ---: | ---: |
| Synthetic | 27 | 20 | 7 | 0 |
| Initial KAGC | 23 | 8 | 9 | 6 |
| Additional KAGC | 53 | 26 | 23 | 4 |
| All | 103 | 54 | 39 | 10 |

Using the report’s statement that neither matcher linked a wrong aircraft on scored fields gives the following reconstruction. The report does not tabulate false links separately. The zeros rely on that statement, pending the original records.

| Matcher | Correct | Wrong | Withheld | False links on controls | Excluded |
| --- | ---: | ---: | ---: | ---: | ---: |
| Haiku 4.5 | 23/54 | 0/54 | 31/54 | 0/39 | 10/103 |
| Haiku 5.5, thinking disabled | 20/54 | 0/54 | 34/54 | 0/39 | 10/103 |

The three losses account for 3/34 withheld positives on 5.5. The other 31 lack individual causes here. On the [additional set](../../scripts/speech/follow-up.md#speech-migration), 5.5 recovered 3/26, leaving 23/26 withheld under the same assumption. The [source and limits](../../scripts/speech/follow-up.md#reproduction-and-limits) cover CMU AirLab’s TartanAviation via twangodev, CC BY 4.0, revision `bc588362d2f877e6ba0910fe7b6e035649d43918`. All real clips came from one airport with provisional listening notes. No independent review occurred here.

## Reproduce locally

Run with installed dependencies and Node 22.24.0. The second check prints total, positive, control and excluded counts, then the index of each identity’s first occurrence within the three selected rows.

```sh
node scripts/speech/score.mts
node --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import { labels } from './scripts/speech/corpus.ts';
import { radioLabels } from './scripts/speech/radio.ts';

const batches = [labels, radioLabels('radio'), radioLabels('extended')];
const all = batches.flat();
assert.equal(new Set(all.map(x => x.id)).size, 103);
for (const group of [...batches, all]) {
  const controls = group.filter(x => x.callsign === null).length;
  const skipped = group.filter(x => x.callsign === 'skip').length;
  console.log(group.length, group.length - controls - skipped, controls, skipped);
}
const selected = [16006, 16008, 180021].map(n =>
  batches[2].find(x => x.id === 'kagc-' + n)?.callsign);
assert.ok(selected.every(x => x && x !== 'skip'));
console.log(selected.map(x => selected.indexOf(x)));
NODE
```

The [eight-case synthetic control](../../scripts/speech/README.md#baseline) scores saved results from deployment `ddf7329`, using one voice and Haiku 4.5. No cases were excluded.

| Field | Raw token | Display token | Correct label | Wrong | Withheld | False on controls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Callsign | 0/6 | 4/6 | 5/6 | 0/6 | 1/6 | 0/2 |
| Runway | 0/7 | 6/7 | 6/7 | 0/7 | 1/7 | 0/1 |

Zero canonical callsign tokens coexisted with five correct links. [Token counts](../../scripts/speech/metrics.ts) cannot diagnose lost spoken identifiers. This control tests saved scoring and cannot compare the two matchers on KAGC.

**Boundary check.** I also tested invented proposals through `verifyTransmissions` and `evaluate`. Join the pre-comma aircraft phrases of [full and hold](../../scripts/speech/cases.ts) in a single KSQL turn, addressing the first and mentioning the second as traffic. With the same snapshot and exact quotes, both proposals at 0.749 were withheld. At 0.750 the addressed aircraft scored correct and the traffic aircraft scored wrong. Separate probes with no quoted identifier, an empty list, a missing candidate and a shared suffix produced `no_identifier`, `no_candidates`, `outside_set` and `ambiguous` respectively. These are synthetic distinctions only.

## Checkpoint before attribution

Neither the study checkout nor the integration checkout had the saved comparison cache. No row-level pair could be independently replayed. The verifier, relevant candidate code and speech scripts match the report revision `8f62b2a`.

If authorized historical records become available, join each clip ID and hash to exactly one original speech record, its frozen candidate list and both matching records from the same run. Check model versions, prompt and verification revision. Compare turn boundaries, candidate identity against the reference, confidence and status. Recount the full cohort before relying on zeros. Stop on missing, duplicate or mismatched records.

The [runner](../../scripts/speech/compare.ts) saves verified turns. Low-confidence turns omit the exact match quote. Establishing which words the matcher chose would require an independently retained original proposal. If unavailable, leave that cause open. Keep private records local. Seek [blinded review](listening-review.md) before any calibration study.

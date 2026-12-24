# Deciding when to replace GPT-4o Transcribe

EXP-004 · SEC-003 · 24 December 2026 · Sector `f8b9835` · **Keep the current default temporarily. No successor qualifies on the published results.** This is a proposed decision rule with a local text check. No audio, model requests, spending, configuration change or deployment.

**Deadline.** OpenAI lists `gpt-4o-transcribe` for shutdown on **26 February 2027**. Checked 24 December in the public [Python](https://github.com/openai/openai-python/blob/3e432ed070623e8b2ea7e131d06b297ca0d36b73/src/openai/types/audio_model.py#L15-L22) and [Node](https://github.com/openai/openai-node/blob/75d5c9d3d240e3480be6fdd25d56401489d1e3e0/src/resources/audio/audio.ts#L55-L63) SDK documentation. Both derive from the same OpenAPI specification. The [deprecations page](https://developers.openai.com/api/docs/deprecations) and legacy platform URL returned proxy 403s. Recheck the date and Gateway availability before any run or release. Allow for earlier loss of access.

## Why a better total can fail

In the [first comparison](../../scripts/speech/comparison.md#results-by-task), GPT-Transcribe turned 1R into 1L on `leading-zero-noisy`. Both matchers accepted it. Two of five more transcriptions repeated the swap, **three of six on one waveform**. GPT-4o Transcribe kept the side six times. Under the [paired comparison policy](../decisions/010-models.md), make one new verified swap a veto regardless of other gains.

I exercised [fieldRunways](../../app/api/ground/runways.ts) and [verifyTransmissions](../../app/api/ground/verify.ts) with the fictional KSFO snapshot, scripted text and invented matcher proposals. Both ends exist. “One right” with 01R yielded 1R. “One left” with 1L yielded 1L. The opposite proposal in either case withheld the runway. All four retained AAL816 and line up and wait. The verifier can catch a contradiction in text. It cannot hear that a plausible “left” was really “right”.

On the [53 additional radio clips](../../scripts/speech/follow-up.md#speech-migration), switching from GPT-4o Transcribe to GPT-Transcribe improved links from 3/26 to 6/26 while runways fell from 10/14 to 8/14 and actions from 5/5 to 3/5. MAI recovered 3/14 runways and 0/5 actions. Neither comparison supplies fresh held-out evidence.

## Proposed paired test

Change speech only. Compare `openai/gpt-4o-transcribe` with **one** named, versioned successor. Require evidence of a changed build before retesting a failed model. Keep [Haiku 5.5 with thinking disabled](../../app/api/ground/model.ts), the 0.75 confidence threshold, prompt, schema, runway directory and verification fixed. Record actual Gateway routes, versions, lockfile and commit. Stop on drift.

| First pass | Locked sample |
| --- | --- |
| 27 + 1 synthetic | [13 clean and 13 noisy phrases plus static](../../scripts/speech/corpus.ts). Keep the [pinned voice and seeded 8 dB noise](../../scripts/speech/fixtures.ts). Add one separate three-second digital silence control. |
| 23 + 53 historical | Keep both KAGC sets separate. [CMU AirLab TartanAviation via twangodev](../../scripts/speech/follow-up.md#reproduction-and-limits), CC BY 4.0, revision `bc588362d2f877e6ba0910fe7b6e035649d43918`. Preserve original candidate lists, including potentially later aircraft. Labels are provisional. |
| 24 held out | Reserve 12 at each of two new towered airports with parallel runways. Require licensed use and independent pre-labeling. No such set is established here. [KBTP](airport-sources.md) can test partial calls separately. It has no tower comparison. |

At each new field preselect six controller instructions covering landing, takeoff, line up and wait and hold short, plus two pilot readbacks, two readiness reports or requests and two traffic or position reports. Include both sides of a common number, at least four noisy turns, two edge-cut identifiers, two intact abbreviations and an identifiable aircraft missing from traffic. Categories may overlap. Vary dates, voices and accents. Keep whole exchanges together, one target per parent, with no known speaker or date shared with development.

Freeze source rights, revision, split, IDs, audio hashes, snapshots and exclusions before results. For new clips allow only traffic observed by clip end. Have two independent listeners adjudicate fields blind to output. Require a full call in the same exchange for a positive partial identity. Keep unresolved fields excluded. Missing coverage blocks qualification. No selective replacements.

Run both arms fresh on identical unhinted 16 kHz mono PCM and identical saved traffic. Give the fixed matcher each arm’s own text. Alternate order within seeded pairs. Run one request at a time. Repeat **five more times** on silence and eight `-noisy` cases named `leading-zero`, `side`, `other-side`, `hold-right`, `readback`, `outside`, `ambiguous`, `noise`. Report six trials per case separately from 128 first passes. Repeats measure instability.

## Require every gate

These limits are proposed for this trial. Lock them before approval.

1. **Complete pairs.** Require one speech row and one matching row per arm, clip and trial, matching the frozen hashes. Score each trial separately to keep clip IDs unique. Empty recognition skips matching with null time and no turns. A verification failure has null turns. Count these separately. Both withhold positives. Report missing, mismatched or duplicate records and stop without a decision. Never impute absence or score only priced successes.
2. **No false confidence.** Use [evaluate](../../scripts/speech/evaluate.ts) across all turns. Count only matched links, instruction runways and the four controller actions. One distinct correct value wins. Ignore one leading runway zero. Empty means withheld. Any other nonempty set is wrong. `null` controls penalize any output, `skip` excludes only that field. Pilot readbacks are action controls. Hold short uses other resolved actions as controls. Report correct, wrong and withheld over positives, false over controls, exclusions over all. Break out sided runways and every swap, omitted or invented side.
3. **Veto.** Reject any wrong or false challenger label, even on one repeat. Inspect changed raw text, corrections, role, turn association and numeric values. Reject new unsupported instructions, swapped aircraft, wrong runway numbers or sides, and words on silence or static. Replacing a wrong label with abstention is acceptable. Unexplained changes block approval.
4. **Keep useful results.** For first passes retain every correct runway and action, including holds. Require at least as many correct links in each set and in the held-out clipped subset. For each repeated case require no loss in correct counts per field across six. Require no increase in empty speech results or failed matches. Zero eligible examples cannot demonstrate coverage.
5. **Time and cost.** For 128 first passes report median and nearest-rank p95 (122nd) of speech plus matching wall time including retries. Show matching alone and pairs with two nonempty recognitions separately. Require median ≤2.5 s, p95 ≤4 s and each ≤110% of baseline on both the full and paired nonempty sets. Require reconciled first-pass cost per 1,000 ≤$1 and ≤110% of baseline. The [earlier study](../../scripts/speech/follow-up.md#timing-and-cost) reported a 1.68 s median and about $0.69 per 1,000. Time browser buffering, upload and queueing separately with mocked delays.

### Small arithmetic check

Invented outputs for six [synthetic cases](../../scripts/speech/corpus.ts), written link / runway / action. A dash means no value. Use the [fixed traffic snapshots](../../scripts/speech/cases.ts).

| Case | Incumbent | Challenger |
| --- | --- | --- |
| leading-zero-noisy | AAL816 / 1R / line up | AAL816 / 1L / line up |
| hold-noisy | — / 12 / — | N734SP / 12 / hold short |
| side-noisy | — / — / landing | UAL1334 / 28R / landing |
| outside-clean | — / 28L / landing | — / 28L / landing |
| readback-clean | DAL452 / 28L / — | DAL452 / 28L / — |
| noise-noisy | — / — / — | — / — / — |

Links improve 2/4 → 4/4. Runways stay 4/5 but one withholding becomes one error in the totals. Actions improve 3/4 → 4/4. Thus 9/13 → 12/13 across positive fields, yet **reject** the new 1L. Hold short improves 0/1 → 1/1 and is already counted in actions. Both arms have zero false links, runways and actions over 2, 1 and 2 controls respectively.

Correct the first side, then vary one cell at a time. 28R in the first row or N124SP in the second gives a wrong positive. Linking UAL1335 on `outside` (United 1336 missing) or assigning a landing clearance on `readback` gives a false positive. Each change fails. An omitted link on `outside` is correct restraint.

**Local verification.** Parsed the table into schema-checked turns and ran `evaluate` on Node 22.24.0. Counts matched by hand. Missing, duplicate and mismatched records failed. The [ground route](../../app/api/ground/route.test.ts), [queue](../../components/scope/useTranscripts.test.ts), configuration GET and five selected [scorer tests](../../scripts/speech/evaluate.test.ts) passed with mocks or synthetic data. These checks establish no model performance.

## Before any spend

**Authorized and actual spend here is $0.** For a separately approved trial, 128 + 9 × 5 = 173 pairs. Two arms mean 346 transcriptions and at most 346 matches. One retry per stage gives at most 692 attempts of each kind, **1,384 total**. Propose a ceiling of $0.01 per attempt including failures and fees, hence **$13.84 maximum**. Verify prices, hard input/output limits, retry routing and an enforced aggregate cap before requesting written owner approval for exact models, data transfer, retention, credentials boundary, requests and USD. Unknown bounds block the run.

The existing [runner](../../scripts/speech/compare.ts) tries three recognizers and two matchers. It cannot enforce this plan. Require a separately reviewed, limited runner with a fresh run ID. Reserve each attempt before dispatch, including retries. No hidden fallbacks, probes or reruns. Keep credentials server-side, evidence private. Reconcile billing against request IDs. Count each attempt once. Stop on a veto, missing price, timeout, cap risk or protocol drift. A stopped run cannot qualify.

## Rollback and replay

Passing supports a separate release review only. Prepare replay by **12 February 2027** for a two-week margin. On a regression restore the pinned prior route only while it remains supported and passes controls. Without a qualified route, switch to replay before shutdown or immediately on earlier loss of access.

[Transcribe off](../../components/scope/useTranscripts.ts) still permits an explicit [one-clip request](../../components/shell/ClipRequest.tsx). A service-wide fallback must block both automatic and manual paths. Require an unavailable [configuration check](../../app/api/transcribe/route.ts), reject both transcription and [matching](../../app/api/ground/route.ts) before reading bodies, cancel queued and in-flight work and ignore late responses. Preserve current-session replay and original text. Never backfill clips. With mocked traffic prove zero model calls across refresh, retune, manual retry, opt-out and recovery. Keep replay available until an approved re-enable and fresh listener choice.

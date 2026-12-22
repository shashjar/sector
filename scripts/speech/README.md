# Synthetic speech check

This small regression set measures how much Sector can recover from one clear synthetic voice. It contains no receiver recordings. It does not measure performance on live radio, other accents, overlapping calls or interference.

[Cases and distractors](cases.ts) are fixed. Speech synthesis runs locally with [eSpeak NG](https://github.com/echogarden-project/espeak-ng-emscripten), en-us at rate 175. Each generated WAV must match its recorded SHA-256 before upload. One call goes to transcription at a time. A nonempty result goes to matching with a fictional traffic snapshot at KSQL or KSFO. Neither model gets the labels.

## Baseline

[Production results](baseline.json) from 22 December 2026, deployment ddf7329, use openai/gpt-4o-transcribe and anthropic/claude-haiku-4.5. The sample is too small to estimate a general accuracy rate.

| Metric | Callsign, 6 identifiable | Runway, 7 identifiable |
| --- | ---: | ---: |
| Correct canonical token in raw text | 0 | 0 |
| Correct canonical token in displayed text | 4 | 6 |
| Correct structured label after matching | 5 | 6 |
| Wrong structured label | 0 | 0 |
| Label withheld | 1 | 1 |
| False labels on negative controls | 0 of 2 | 0 of 1 |

Canonical tokens measure formatting. A listener can recognize “two eight right” even without the written token 28R. The scorer requires a standalone identifier and a runway token after RUNWAY or RWY. It accepts either spelling of a leading zero and requires the correct side. A label counts only if the set of distinct values is exactly the expected singleton. Missing evidence is scored separately. Controls include a shared callsign suffix and an untargeted broadcast.

Manual review of the actual words gives a different picture. All seven spoken runways and four complete callsigns survived transcription intact. “SSF 5432 Lima” retained the correct tail sequence but lost “Cessna.” Matching linked the right registration yet left the stray “SSF” prefix in the displayed text. The abbreviated call lost its entire identifier, and the ambiguous suffix became “Corsair Papa.” Neither produced a guessed link. The KSFO test snapshot used 01R while Sector’s airport data used 1R. The original server filtered that equivalent runway out before matching. The typical client uses the airport data’s own spelling.

## Focused recheck

On deployment 6ecb4db, sending just the two affected raw transcripts with their original snapshots to the production matching API returned 1R and AAL816 for the leading-zero case. The other case returned runway 30 and withheld the aircraft link because “SSF” contradicted the proposed registration. That conservative outcome loses a true link in this synthetic example, where the intended words are known. A listener would not have that answer key. The baseline remains the original eight-call run.

## Reproduce

From the repository root, inspect the checked-in results with no model calls.

```sh
node scripts/speech/score.mts
npm test -- scripts/speech
```

To regenerate the clips, install the pinned synthesizer outside the app dependencies. The generator keeps the audio in memory.

```sh
npm install --prefix .cache/speech --ignore-scripts --no-fund --no-audit @echogarden/espeak-ng-emscripten@0.3.5
node scripts/speech/run.mts --check
```

To run a fresh comparison against a configured local server, explicitly opt into up to eight transcription and eight matching requests. These consume model quota. Use a separate output file. Model responses may vary.

```sh
node scripts/speech/run.mts --send http://localhost:3000 > .cache/speech/run.jsonl
node scripts/speech/score.mts .cache/speech/run.jsonl
```

Review the returned text and labels alongside the source phrases. Treat any new false link as a regression even if token coverage improves. Never substitute live audio in this test.

## Paired model comparison

[Results and limitations](comparison.md) cover six combinations. The local runner uses Sector’s production schema, prompt, candidate preparation and verification. No model-selection endpoint is exposed. The audio and detailed results stay under the ignored `.cache/speech` directory. The synthetic condition uses 13 phrases, each with a clean and a noisy version, plus static alone. The radio condition uses 23 licensed excerpts from [CMU AirLab’s TartanAviation](https://theairlab.org/tartanaviation/) via the [utterance dataset](https://huggingface.co/datasets/twangodev/tartanaviation-atc-adsb-utterances).

Use Node 22.18 or later from the repo root. The following commands download the tools and the licensed recordings and validate the inputs without calling AI services.

```sh
npm install --prefix .cache/speech --ignore-scripts --no-fund --no-audit @echogarden/espeak-ng-emscripten@0.3.5 tsx@4.21.0
node scripts/speech/fetch-radio.mts
node --import ./.cache/speech/node_modules/tsx/dist/loader.mjs scripts/speech/compare.ts --check
node --import ./.cache/speech/node_modules/tsx/dist/loader.mjs scripts/speech/compare.ts --check --radio
```

The next commands consume AI Gateway quota using the key in `.env.local`. Together they request 150 transcriptions and up to 300 matches, plus potential retries. Use a new run name for each fresh measurement. Reusing the same name resumes completed steps only when the same models and audio are used. Use a fresh name whenever prompts, traffic or verification change.

```sh
node --env-file=.env.local --import ./.cache/speech/node_modules/tsx/dist/loader.mjs scripts/speech/compare.ts --send pilot
node --env-file=.env.local --import ./.cache/speech/node_modules/tsx/dist/loader.mjs scripts/speech/compare.ts --send tower --radio
```

Score locally. Each JSON line summarizes one combination and lists discrepancies. The common subset excludes clips with an empty transcript or missing cost from any provider. Use the complete runs for accuracy. Summing all six costs would double-count speech requests because each was reused.

```sh
node scripts/speech/report.mts .cache/speech/pilot
node scripts/speech/report.mts .cache/speech/pilot noisy
node scripts/speech/report.mts .cache/speech/tower radio
node scripts/speech/report.mts .cache/speech/pilot common .cache/speech/tower
```

## Additional radio clips

The separate `--extended` set contains 53 more licensed KAGC clips. The following commands download and validate those clips, run a **paid** comparison (159 transcriptions and up to 318 matches before retries) and score the output. Stop after the first two commands for a check without AI requests.

```sh
node scripts/speech/fetch-radio.mts --extended
node --import ./.cache/speech/node_modules/tsx/dist/loader.mjs scripts/speech/compare.ts --check --extended
node --env-file=.env.local --import ./.cache/speech/node_modules/tsx/dist/loader.mjs scripts/speech/compare.ts --send additional --extended
node scripts/speech/report.mts .cache/speech/additional extended
node scripts/speech/report.mts .cache/speech/pilot all .cache/speech/tower .cache/speech/additional
```

The `matching` object isolates matching time and reported cost. It excludes requests skipped on empty transcripts. The scorer now treats pilot readbacks as negative controls for controller clearances and excludes disputed actions from the hold-short count. The original comparison used the earlier scorer.

The original eight-case check still accepts `--check` or `--send <origin>`. Add `--expanded` for all 27 synthetic clips. This separate endpoint check uses the server’s configured defaults and never sends the radio corpus.

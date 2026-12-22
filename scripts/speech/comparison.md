# Sector model comparison · 22 December 2026

This is the original baseline. See the [follow-up on 103 clips](follow-up.md) for the current matcher, revised scoring and clearance checks.

**Keep the current speech model for now. Evaluate Haiku 5.5 first for matching.** It retained the current pipeline’s correct callsign and runway counts, avoided two false takeoff labels on the same transcripts and reduced measured cost by 74%. The slowest responses took longer. No production model setting changed.

The most important finding is a verification gap. A pilot reporting readiness can receive a **Cleared for takeoff** label in Sector. Require evidence of an actual clearance in the quoted words before displaying a clearance label. Keep the original audio and text available when the evidence is weak. This is a study tool.

## Results by task

Each row covers 27 synthetic clips and 23 real radio clips. The fractions count correct structured labels on eligible examples. A withheld label counts as a miss. The final column counts spurious takeoff labels on the 22 real clips without a takeoff clearance.

| Speech model | Haiku | Synthetic callsigns | Synthetic runways | Hold short | Radio callsigns | Radio runways | False takeoff labels |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-4o Transcribe | 4.5 | 15/20 | 22/22 | 7/8 | 2/8 | 3/3 | 2 |
| GPT-4o Transcribe | 5.5 | 15/20 | 22/22 | 8/8 | 2/8 | 3/3 | 0 |
| GPT-Transcribe | 4.5 | 11/20 | 20/22 | 7/8 | 2/8 | 2/3 | 1 |
| GPT-Transcribe | 5.5 | 11/20 | 21/22 | 7/8 | 1/8 | 2/3 | 1 |
| MAI-Transcribe 2.5 | 4.5 | 18/20 | 19/22 | 7/8 | 2/8 | 1/3 | 1 |
| MAI-Transcribe 2.5 | 5.5 | 18/20 | 19/22 | 8/8 | 2/8 | 1/3 | 0 |

All combinations identified the single real takeoff clearance. None attached an incorrect verified aircraft label on the scored examples. Only eight radio clips had an identifiable callsign in the available traffic. The four clearance-related types scored were landing, takeoff, line up and wait, and hold short. The scripted landing readback also accepts a readback tag. No real hold-short example was present.

- **Runway side.** On `leading-zero-noisy`, GPT-Transcribe changed 1R to 1L. Both matchers accepted it. Five additional transcriptions of those same bytes yielded the wrong side twice more. GPT-4o Transcribe and MAI got the side right in all six attempts each. Repeating one failure checks reproducibility, not an overall error rate.
- **False clearance.** In TartanAviation row 7010 a pilot reported being ready. The actual clearance came in row 7011. With the GPT-4o transcript of 7010, Haiku 4.5 produced a takeoff label and 5.5 did not. Five additional matches of that fixed transcript per model reproduced those outcomes every time. With GPT-Transcribe’s wording, both matchers produced the false label on the original and all five repeats. The other false label on the current pipeline was a taxi-related fragment in row 7007.
- **Noise.** On noisy synthetic speech, MAI with Haiku 5.5 recovered 9/10 callsigns and 8/11 runways. GPT-4o with Haiku 5.5 recovered 6/10 and 11/11 respectively. MAI omitted runway labels on several distorted numbers. It also turned 28 into 2 on the real clearance. Sector withheld that unsupported number.
- **Missing text.** GPT-Transcribe produced no text on three real clips. Both newer speech models returned no transcript on static alone. The SDK raises `NoTranscriptGeneratedError`, which the current route treats as an error. The benchmark records a missing transcript and skips matching. GPT-4o produced text on static without a resulting instruction. One noisy GPT-Transcribe result failed verification with Haiku 4.5 and counts as missing labels.

## Cost and latency

Gateway cost metadata and local wall-clock times for the 46 clips with nonempty transcripts and recorded costs across all six combinations. The four excluded clips remain in the accuracy results. Values per 1,000 are linear estimates for this mix of short clips and small candidate lists. Actual costs depend on audio length and traffic density.

| Speech model | Haiku | USD per 1,000 clips | Median seconds | 95th percentile seconds |
| --- | --- | ---: | ---: | ---: |
| GPT-4o Transcribe | 4.5 | 2.73 | 2.18 | 3.22 |
| GPT-4o Transcribe | 5.5 | 0.70 | 2.16 | 4.00 |
| GPT-Transcribe | 4.5 | 2.73 | 2.17 | 2.91 |
| GPT-Transcribe | 5.5 | 0.69 | 2.55 | 3.92 |
| MAI-Transcribe 2.5 | 4.5 | 2.56 | 1.97 | 2.84 |
| MAI-Transcribe 2.5 | 5.5 | 0.50 | 2.20 | 3.58 |

Times add the speech request and the individual match request. One stream of requests ran per recognizer in parallel. Matcher order alternated. The times exclude browser buffering, upload to Sector and queue delays. Cost metadata for the main comparisons and repeats totaled about $0.48, excluding missing usage records, retries without reported cost and the separate production baseline.

## Method and limits

The [runner](compare.ts) gave each speech model identical 16 kHz WAV bytes without hints. Both matchers received the same text for that speech result. The production prompt, schema, runway filter, candidate validation and final verification were shared. The synthetic set contains one eSpeak voice, 13 phrases in clean and filtered versions with seeded noise at an 8 dB whole-clip signal-to-noise ratio, plus static. The speech and matching models never received the answer key.

Radio data came from [TartanAviation](https://theairlab.org/tartanaviation/) by Jay Patrikar and colleagues, CMU AirLab, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), segmented by [twangodev](https://huggingface.co/datasets/twangodev/tartanaviation-atc-adsb-utterances). The [source repository](https://github.com/castacks/TartanAviation) documents the license. We used unmodified WAVs from rows 0–10 and 7000–7011 of revision `bc588362d2f877e6ba0910fe7b6e035649d43918` at KAGC. Nearby identifiers came from the parent clip's ADS-B list. Those lists can be incomplete. No recorded audio or detailed radio transcripts are checked in.

The [radio labels](radio.ts) were assigned by listening before examining model outputs. Six callsign judgments and one runway judgment were excluded where the words were clipped or ambiguous. These labels have no independent second review. The clips include repeated speakers, short fragments and only one airport. The results cannot establish general accuracy or certify any model for flight operations.

[Reproduction commands](README.md#paired-model-comparison) use the ignored local cache. Before changing the default, expand the radio set to parallel runways, more controllers, accents, clipped speech and additional requests without clearance. Schedule a successor evaluation before [OpenAI retires GPT-4o Transcribe on February 26, 2027](https://developers.openai.com/api/docs/deprecations).

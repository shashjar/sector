# Choosing the matcher · 22 December 2026

Sector now defaults to Haiku 5.5 with thinking disabled for matching. It costs less and missed fewer runways and controller instructions in this test. It also withheld three more correct aircraft links. The confidence threshold stays unchanged.

## Same speech, different matcher

Both matchers received the same 103 saved GPT-4o Transcribe outputs and the same traffic snapshots. Both used the revised prompt and the new checks for explicit controller wording. Counts include the original 27 synthetic and 23 radio cases plus 53 additional radio clips. A miss includes abstention. The four actions are takeoff, landing, line up and wait, and hold short.

| Matcher | Aircraft links | Runways | Controller actions | False actions | Median match | 95th percentile match | Matching cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Haiku 4.5 | 23/54 | 26/39 | 20/24 | 0/75 | 1.38 s | 2.12 s | $0.256 |
| Haiku 5.5, thinking disabled | 20/54 | 31/39 | 22/24 | 0/75 | 1.01 s | 1.29 s | $0.034 |

The three lost links were low-confidence matches on rows 16006, 16008 and 180021. Neither matcher linked a wrong aircraft or displayed a wrong runway on the scored fields. Both withheld a takeoff clearance on rows 7007 and 7010 and kept it on 7011. The scorer now treats the two scripted landing readbacks as negative controls. Both models got six of eight hold-short cases. The other two noisy transcripts lost the word “hold”.

The app checks the words in the text. Speech errors can still produce plausible but incorrect text, and the model can mistake the speaker. The checks also suppress some valid labels, especially when several calls share one clip. Replay and original wording remain available. Use this tool for study only.

## Timing and cost

In a preliminary sweep on the original 50 transcripts, Haiku 5.5 took 2.88 seconds at the 95th percentile with default settings, 1.92 seconds at low effort and 1.26 seconds with [thinking disabled](https://platform.claude.com/docs/en/build-with-claude/thinking/turn-off). Haiku 4.5 took 2.16 seconds. The table above is a separate run after the changes to the prompt and verification.

Costs use AI Gateway metadata. Including the same $0.037 of speech requests, the totals for 103 clips were $0.293 and $0.071, respectively. Extrapolated to 1,000 clips of this mix, that is about $2.85 and $0.69. Summing recorded speech and matching times gave median totals of 2.13 and 1.68 seconds. Wall-clock request timings exclude playback, segmentation, browser upload and queues. Request order alternated, with three or four clips in flight. Provider load and routing can change the result. The follow-up experiments including exploratory runs reported about $1.26 in total, excluding unreported costs and separate app checks.

## Speech migration

On the **53 additional radio clips** with the selected matcher, GPT-4o Transcribe recovered 3/26 links, 10/14 runways and 5/5 actions. GPT-Transcribe recovered 6/26, 8/14 and 3/5, with three empty transcripts. MAI-Transcribe 2.5 recovered 6/26, 3/14 and 0/5. Aircraft identification remains weak. These clips often start or end halfway through an identifier.

Keep GPT-4o Transcribe temporarily. In the [first comparison](comparison.md), GPT-Transcribe changed runway 1R to 1L on three of six repetitions of one noisy clip. Before [the scheduled February 26, 2027 shutdown](https://developers.openai.com/api/docs/deprecations), test alternatives on additional airports, parallel runways, repeated speakers, abbreviated identifiers and silence. Review incorrect sides and false clearances individually before changing the speech default.

## Reproduction and limits

See the [runner instructions](README.md#paired-model-comparison) and [listening notes](radio.ts). The additional clips are unmodified audio from [TartanAviation](https://theairlab.org/tartanaviation/) by Jay Patrikar and colleagues at CMU AirLab, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), via [twangodev’s utterance dataset](https://huggingface.co/datasets/twangodev/tartanaviation-atc-adsb-utterances) at revision `bc588362d2f877e6ba0910fe7b6e035649d43918`. The sample uses up to eight clips per window of 40 rows, three to under thirteen seconds long with up to ten aircraft. The downloader lists the seven contributing windows and checks the revision. No LiveATC audio was used for this comparison.

I made two listening passes on the additional clips before checking model responses and excluded disputed fields. Those passes share one reviewer. These are provisional labels, without independent human review. All 76 radio clips are from KAGC, several feature the same aircraft and the traffic lists may be incomplete. Only six real calls had a scored positive controller action. The synthetic samples use one voice. These measurements cannot establish general accuracy.

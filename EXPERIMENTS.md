# Sector research

Start with the [runner and cost boundaries](scripts/speech/README.md) and [research protocol](docs/agents/research.md). A completed experiment can recommend leaving the product unchanged.

| Study | Evidence and limits | Next decision |
| --- | --- | --- |
| [EXP-001 · Speech and matching](scripts/speech/comparison.md) | Paired 27 synthetic and 23 licensed calls exposed false clearances and a repeated runway-side error | Keep negative controls in the suite |
| [EXP-002 · Matcher follow-up](scripts/speech/follow-up.md) | Across 103 clips Haiku 5.5 improved runways and actions while withholding three more correct links. All real calls came from KAGC | Revisit on independently annotated, held-out airports |
| [Aircraft positions and device clocks](docs/experiments/traffic-positions.md) | Synthetic flights and clocks. Projecting by full report age removes the lag in straight flight but worsens old reports of continuous steep circling. A slow clock kept silent aircraft for minutes | Check response headers on the deployed CDN when hosted checks are authorized |
| [Local traffic verification](docs/experiments/redis-local.md) | 28 tests passed, including four Redis integration cases with two handlers and synthetic traffic | [Operator plan](docs/traffic-verification.md) prepared. Hosted checks require approval |
| [Traffic sharing](docs/experiments/traffic-sharing.md) | In a one-process simulation, shared areas plus a two-second hold cut refusals for 10 viewers in one metro from 44% to 0%. The grid alone did nothing for distant viewers | Choose whether to spend twice the provider calls on a 5-second refresh |
| [Readback comparison](docs/experiments/readback-cases.md) | Five matching and four contradictory synthetic replies paired for listening. All 172 uncertain suffix cases required review in the field drill. | Compare action, object, addressee and current revision separately in the simulator |
| [Private spoken drafts](docs/experiments/flight-offline-speech.md) | Six fictional text checks showed that a swapped identity and replay of Ground could each pass as a pilot reply. No speech trials. | Keep recognition disabled. Test review with synthetic drafts only. |
| [N458SP source review](docs/product/flight/n458sp-sources.md) | 26 distinct files across 27 links. Identity, historical equipment and revision evidence cross-checked independently. | Keep specific modes withheld until current installation, applicable records, rights and qualified review agree. |

## Questions to investigate

| ID | Question | Starting point |
| --- | --- | --- |
| EXP-003 | Do abbreviated links transfer to another airport? | [KBTP source proposal](docs/experiments/airport-sources.md) completed in [SEC-001](https://github.com/shashjar/sector/issues/1). No samples acquired. Use the [blinded review](docs/experiments/listening-review.md) and [link error categories](docs/experiments/link-loss.md) before drawing conclusions |
| EXP-004 | Which speech successor preserves evidence? | [Comparison plan](docs/experiments/speech-migration.md) prepared. No successor selected |
| EXP-005 | How many identifiers are clipped by segmentation? | Compare matched boundaries on permitted audio |
| EXP-006 | How does candidate density affect wrong links? | Fixed transcripts, controlled distractors |
| EXP-007 | When does context from preceding turns help? | Vary prior turns without leaking future calls |
| EXP-008 | What coverage is lost by conservative thresholds? | Calibrate and evaluate on separate splits |
| EXP-009 | Which errors flip left and right? | Repeat noisy controls and audit individual failures |
| EXP-010 | Can deterministic checks recover more valid labels? | Replay fixed responses and track new false positives |
| EXP-011 | Where does perceived latency arise? | [Synthetic queue exercise](docs/experiments/latency.md) reproduced four seconds of waiting. Visible delay still needs measurement |
| EXP-012 | Do listeners understand uncertain corrections? | Compare original and corrected views in a scripted usability task |

Link each report once as evidence becomes available. Mark designs, pending reviews and accepted conclusions distinctly. Keep proposed assignments in [the queue](docs/agents/queue.md). Never commit raw recordings, detailed provider output or personal flight data.

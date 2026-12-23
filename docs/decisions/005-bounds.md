# Bound replay and processing

In use at `762fc1f` · recorded 2026-12-23

Indefinite replay history and unbounded model work would accumulate memory and latency. Retain 60 clips, process two at once and let eight wait.

Overflow remains replayable until eviction. Revisit limits only with soak, retune, memory and latency evidence.

See [components/scope/useSegmenter.ts](../../components/scope/useSegmenter.ts) and [components/scope/useTranscripts.ts](../../components/scope/useTranscripts.ts).

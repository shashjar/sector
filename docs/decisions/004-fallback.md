# Preserve the original transcript

In use at `762fc1f` · recorded 2026-12-23

Matching can fail after successful recognition. Show the original wording and allow matching to retry with the original snapshot without resending audio.

Keep an explicit distinction between empty recognition and failed matching. Revisit if clip lifecycle or provider interfaces change.

See [components/scope/useTranscripts.ts](../../components/scope/useTranscripts.ts) and [tests/transcript-status.spec.ts](../../tests/transcript-status.spec.ts).

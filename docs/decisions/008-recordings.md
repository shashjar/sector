# Keep readback recordings local

In use at `762fc1f` · recorded 2026-12-23

The learner can listen to a take and compare it with a reply without uploading microphone audio. Release the in-memory take when the interaction ends.

Automatic cloud grading is excluded. Revisit only with an explicit user choice, reviewed retention terms and cleanup tests.

See [components/shell/ReplyRecorder.tsx](../../components/shell/ReplyRecorder.tsx) and [docs/providers.md](../../docs/providers.md).

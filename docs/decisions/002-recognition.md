# Keep speech recognition separate from grounding

In use at `762fc1f` · recorded 2026-12-23

A candidate list can bias recognition toward a plausible nearby aircraft. Send audio without vocabulary hints, then use the captured context in a separate matching request.

This adds a request and latency. Compare any assisted alternative on held-out wrong links as well as recovery before revisiting.

See [app/api/transcribe/route.ts](../../app/api/transcribe/route.ts) and [app/api/ground/prompt.ts](../../app/api/ground/prompt.ts).

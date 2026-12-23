# Keep radio practice local and deterministic

In use at `a556ffd` · recorded 2026-12-23

A learner needs to hear the same call again, inspect a missed detail and retry without a receiver or microphone. The three drills use fictional scripts, transient answers and optional [English device speech](../../components/practice/usePracticeVoice.ts). Only the script is spoken. Keep a text path when no local voice is available, stop playback on interruption and keep these routes outside page analytics.

A live receiver cannot supply repeatable examples. Remote speech and microphone grading would introduce new data flows and recognition errors. Listed alternatives in [typed readbacks](../../lib/practice/readback.ts) support specific examples. A mismatch can reflect unlisted wording. In [Listen first](../../components/shell/compareWords.ts), compare with the original AI transcript, ignoring case and trailing sentence punctuation while preserving decimals, signs and runway sides. The audio remains the evidence. Neither interaction certifies proficiency.

Revisit spoken input or broader equivalence after reviewing ambiguous examples, instructor feedback, interruption behavior and privacy in SEC-012 and SEC-013. Preserve replay and a text fallback. See [provider boundaries](../providers.md), [drill coverage](../../tests/readback-drill.spec.ts) and [listening coverage](../../tests/listen-first.spec.ts).

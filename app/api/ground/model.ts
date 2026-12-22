const HAIKU_55 = "anthropic/claude-haiku-5.5";

// Keep the benchmark and route on the same settings. On the short extraction
// task, disabling thinking reduced tail latency (scripts/speech/follow-up.md).
export function groundingModel(model = HAIKU_55) {
  if (model !== HAIKU_55) return { model };
  return { model, providerOptions: { anthropic: { thinking: { type: "disabled" } } } };
}

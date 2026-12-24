import type { Preflight, PreflightAction } from "@/lib/practice/flight/preflight";

export type Step = {
  state: Preflight;
  dispatch: (action: PreflightAction) => void;
};

export const split = "grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-2 lg:gap-9";
export const column = "grid min-w-0 gap-4";
export const card = "min-w-0 space-y-3 rounded-xl border border-border bg-surface p-4";
export const row = "flex flex-wrap items-center gap-2";
export const muted = "text-sm leading-relaxed text-text-dim";
export const quiet = "min-h-11 cursor-pointer rounded-lg px-2 text-sm text-text hover:bg-surface-2";
export const summary = "min-h-11 cursor-pointer py-3 text-sm font-medium text-[#a8f4fb]";
export const nextStep = {
  inspect: "Inspect left wheel",
  passenger: "Answer passenger",
  record: "Check records",
} as const;

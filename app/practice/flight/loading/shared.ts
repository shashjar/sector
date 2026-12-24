import { key, primary } from "../../avionics/styles";

export const split = "grid grid-cols-1 items-start gap-[20px] @min-[48rem]:grid-cols-2 @min-[48rem]:gap-9";
export const card = "min-w-0 space-y-[10px] rounded-xl border border-border bg-surface p-[12px] @min-[28rem]:p-4";
export const muted = "text-sm leading-relaxed text-text-dim";
export const title = "text-lg font-semibold leading-tight tracking-tight text-white @max-[18rem]:text-base";
export const row = "flex flex-wrap items-center gap-2";
export const action = primary + " min-h-[44px]!";
export const secondary = key + " min-h-[44px]!";
export const link = "min-h-[44px] cursor-pointer text-left text-sm font-medium text-[#a8f4fb] underline underline-offset-4";

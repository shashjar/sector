import { useState, type ChangeEvent } from "react";
import { detailLimit, textLimit } from "@/lib/practice/aircraftProfile";

export const primary = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-accent-bright px-4 py-2 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68] disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-text";
export const secondary = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-border-strong px-3 py-2 text-sm text-text hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50";
export const quiet = "min-h-10 cursor-pointer rounded-lg px-2 py-1 text-sm text-text-dim hover:text-text disabled:cursor-not-allowed disabled:opacity-50";
export const input = "mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-border-strong bg-bg px-3 py-2 text-base text-text sm:text-sm";
export const card = "min-w-0 rounded-xl border border-border bg-surface p-4 sm:p-5";
export const kicker = "font-mono text-[0.68rem] uppercase tracking-[0.14em] text-accent-bright";
export const note = "text-sm leading-relaxed text-text-dim";
export const hint = "text-xs leading-relaxed text-text-dim";

export function Field({ label, value, change, multiline, required }: {
  label: string;
  value: string;
  change: (value: string) => void;
  multiline?: boolean;
  required?: boolean;
}) {
  const [tooLong, setTooLong] = useState(false);
  const limit = multiline ? detailLimit : textLimit;
  const props = {
    value, required, autoComplete: "off", autoCorrect: "off", spellCheck: false, className: input,
    onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
      // A native maxLength could silently truncate a pasted number.
      const text = event.target.value;
      setTooLong(text.length > limit);
      if (text.length <= limit) change(text);
    },
  };
  return (
    <label className="block min-w-0 text-sm">
      {label}
      {multiline ? <textarea rows={2} {...props} /> : <input type="text" {...props} />}
      {tooLong && <span role="alert" className="mt-1 block text-xs text-accent-bright">Edit rejected. Use up to {limit} characters.</span>}
    </label>
  );
}

import type { ReactNode } from "react";

export const field = "mt-2 block w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-base leading-relaxed text-text placeholder:text-text-dim";
export const panel = "rounded-xl border border-border bg-surface p-4 sm:p-6";
export const action = "min-h-11 cursor-pointer rounded-md bg-accent px-4 py-2 text-sm font-medium text-bg hover:bg-accent-bright";
export const secondary = "min-h-11 cursor-pointer rounded-md border border-border-strong px-4 py-2 text-sm text-text hover:bg-surface-2";
export const dim = "mt-2 text-sm leading-relaxed text-text-dim";

export function Source({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="text-sm text-accent-bright underline underline-offset-4">
    {children}<span aria-hidden="true"> ↗</span>
  </a>;
}

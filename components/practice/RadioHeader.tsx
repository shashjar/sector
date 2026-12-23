import Link from "next/link";

export function RadioHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="shrink-0 border-b border-border bg-surface">
      <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center gap-x-3 gap-y-0 px-3 sm:px-6">
        <Link href="/practice#radio" prefetch={false} className="py-3 text-xs text-text-dim hover:text-text sm:text-sm">← All practice</Link>
        <span className="hidden border-l border-border pl-3 font-mono text-xs tracking-[.18em] sm:block">SECTOR</span>
        <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
        <div className="ml-auto py-2 text-xs text-text-dim sm:text-sm">{children}</div>
      </div>
    </header>
  );
}

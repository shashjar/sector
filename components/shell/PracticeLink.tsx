import Link from "next/link";

export function PracticeLink({ listening }: { listening: boolean }) {
  return (
    <Link href="/practice/ksql" className="group flex items-center justify-between gap-3 rounded-lg border border-accent/40 bg-accent-wash px-3 py-2.5 text-left hover:border-accent">
      <span>
        <span className="block text-[0.82rem] font-medium text-accent-bright">Practice the KSQL pattern</span>
        <span className="mt-0.5 block text-xs text-text">{listening ? "Leaving stops audio and clears clips and bookmarks." : "Scripted lesson · No live radio"}</span>
      </span>
      <span aria-hidden="true" className="text-accent-bright">→</span>
    </Link>
  );
}

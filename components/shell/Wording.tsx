import { memo, useState } from "react";
import { compareWords } from "./compareWords";

function highlight(tokens: string[], changed: Set<number>) {
  return tokens.map((text, index) => changed.has(index)
    ? <mark key={index} className="rounded-sm bg-accent-wash text-accent-bright">{text}</mark>
    : text);
}

const Comparison = memo(function Comparison({ original, corrected }: { original: string; corrected: string }) {
  const { a, b, left, right } = compareWords(original, corrected);
  return (
    <div role="group" aria-label="Transcript comparison" className="mt-2 grid grid-cols-2 divide-x divide-border-strong rounded border border-border-strong bg-bg/50">
      {(["Original", "Corrected"] as const).map((label, index) => (
        <div key={label} className="min-w-0 px-2 py-2">
          <span className="label">{label}</span>
          <p className="mt-1 text-[0.82rem] leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {index === 0 ? highlight(a, left) : highlight(b, right)}
          </p>
        </div>
      ))}
    </div>
  );
});

export function Wording({ original, corrected }: { original: string; corrected: string | null }) {
  const [compare, setCompare] = useState(false);
  const changed = corrected !== null && corrected !== original;
  return (
    <>
      {changed && compare ? <Comparison original={original} corrected={corrected} /> : (
        <p className="mt-1 text-[0.82rem] leading-snug wrap-anywhere text-text">
          {corrected === null && <span className="mr-1 text-xs text-text-dim">Original</span>}
          {corrected ?? original}
        </p>
      )}
      {changed && (
        <button type="button" aria-expanded={compare}
          className="mt-0.5 flex min-h-7 items-center gap-1.5 rounded text-xs text-text-dim hover:text-text aria-expanded:text-accent-bright"
          onClick={event => {
            const card = event.currentTarget.parentElement;
            setCompare(!compare);
            requestAnimationFrame(() => card?.scrollIntoView({ block: "nearest" }));
          }}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
            <rect x="1" y="2" width="14" height="12" rx="2" /><path d="M8 2v12M3 6h3M3 9h2M10 6h2M10 9h3" />
          </svg>
          {compare ? "Close comparison" : "Compare wording"}
        </button>
      )}
    </>
  );
}

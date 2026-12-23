import { memo, useState } from "react";
import type { ClipFlag } from "@/components/scope/useTranscripts";
import { compareWords } from "./compareWords";

function highlight(tokens: string[], changed: Set<number>) {
  return tokens.map((text, index) => changed.has(index)
    ? <mark key={index} className="rounded-sm bg-accent-wash text-accent-bright underline decoration-dotted underline-offset-2">{text}</mark>
    : text);
}

function focusComparison(element: HTMLDivElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "start" });
}

export const Comparison = memo(function Comparison({ before, after, listening = false, flag }: {
  before: string;
  after: string;
  listening?: boolean;
  flag?: ClipFlag;
}) {
  const { a, b, left, right, limited } = compareWords(before, after, listening ? "listening" : "literal");
  const labels = listening ? ["Your copy", "Original AI"] : ["Original", "Corrected"];
  return (
    <div role="group" aria-label={listening ? "Listening comparison" : "Transcript comparison"}
      tabIndex={listening ? -1 : undefined} ref={listening ? focusComparison : undefined}
      className="mt-2 grid scroll-mt-1 grid-cols-2 rounded border border-border-strong bg-bg/50">
      {flag && <p className="col-span-2 px-2 pt-2 text-xs text-accent-bright">Flagged · {flag}. Original text only.</p>}
      {labels.map((label, index) => (
        <div key={label} className={"min-w-0 px-2 py-2" + (index ? " border-l border-border-strong" : "")}>
          <span className="label">{label}</span>
          <p className="mt-1 text-[0.82rem] leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {index === 0 ? highlight(a, left) : highlight(b, right)}
          </p>
        </div>
      ))}
      {limited && <p className="col-span-2 px-2 pb-2 text-xs text-text-dim">Long text · Highlights off</p>}
    </div>
  );
});

export function Wording({ original, corrected }: { original: string; corrected: string | null }) {
  const [compare, setCompare] = useState(false);
  const changed = corrected !== null && corrected !== original;
  return (
    <>
      {changed && compare ? <Comparison before={original} after={corrected} /> : (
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

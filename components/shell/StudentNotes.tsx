import { memo } from "react";

import type { TranscriptTurn } from "@/components/scope/useTranscripts";
import { FAA_AIRPORTS, FAA_GLOSSARY, FAA_RADIO, studyNotes } from "@/lib/atcGlossary";

export const StudentNotes = memo(function StudentNotes({ turn }: { turn: TranscriptTurn }) {
  const { spelling, terms } = studyNotes(turn);
  if (!spelling && !terms.length) return null;
  return (
    <details
      key={turn.original}
      className="group mt-1 text-xs leading-relaxed text-text-dim"
      onToggle={(event) => {
        if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1.5 rounded text-accent-bright hover:underline [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
          <path d="M1 3q4-1 7 1 3-2 7-1v10q-4-1-7 1-3-2-7-1ZM8 4v10" />
        </svg>
        Study notes
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" className="group-open:rotate-180">
          <path d="m1 3 4 4 4-4" />
        </svg>
      </summary>
      <div className="space-y-2 rounded border border-border bg-bg/60 px-2.5 py-2">
        {spelling && (
          <div>
            <p className="font-medium wrap-anywhere text-text">Callsign spelling · {turn.callsign}</p>
            <p className="text-accent-bright">{spelling}</p>
            <p>Radio calls may use a shorter form or an operator name.</p>
          </div>
        )}
        {terms.length > 0 && (
          <dl className="space-y-2">
            {terms.map(({ name, meaning }) => (
              <div key={name}>
                <dt className="font-medium text-text">{name}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="border-t border-border pt-2">
          <p>For study only. Transcripts can contain errors.</p>
          <div className="flex flex-wrap gap-x-3 pt-1 underline-offset-2 [&>a]:underline [&>a]:hover:text-text">
            {terms.length > 0 && (
              <a href={FAA_GLOSSARY} target="_blank" rel="noreferrer">FAA Pilot/Controller Glossary</a>
            )}
            <a href={FAA_RADIO} target="_blank" rel="noreferrer" title="Radio communications and phraseology">AIM 4-2</a>
            {terms.some(({ name }) => name === "Hold short") && (
              <a href={FAA_AIRPORTS} target="_blank" rel="noreferrer" title="Airport operations">AIM 4-3</a>
            )}
          </div>
        </div>
      </div>
    </details>
  );
});

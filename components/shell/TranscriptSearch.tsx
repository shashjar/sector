import { useMemo, useRef } from "react";

import type { TranscriptEntry } from "@/components/scope/useTranscripts";
import { EMPTY_FILTER, transcriptOptions, type TranscriptFilter, type TranscriptTag } from "./filterTranscript";

function key(tag: TranscriptTag) {
  return `${tag.group}/${tag.label}`;
}

export function TranscriptSearch({ filter, entries, count, total, onChange, onStopReplay }: {
  filter: TranscriptFilter;
  entries: Map<string, TranscriptEntry>;
  count: number;
  total: number;
  onChange: (value: TranscriptFilter) => void;
  onStopReplay?: () => void;
}) {
  const groups = useMemo(() => transcriptOptions(entries, filter.tag), [entries, filter.tag]);
  const active = filter.tag || filter.query.trim();
  const search = useRef<HTMLInputElement>(null);
  return (
    <div role="search" aria-label="Transcript" className="shrink-0 border-b border-border bg-bg/50 px-2 py-1.5">
      <div className="flex flex-col gap-1.5 @min-[530px]:flex-row">
        <input
          ref={search}
          type="search"
          aria-label="Search transcript"
          placeholder={filter.tag?.group === "Review" ? "Search original words" : "Callsign, runway or instruction"}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          value={filter.query}
          onChange={(event) => onChange({ ...filter, query: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
          }}
          className="h-8 min-w-0 rounded border border-border-strong bg-surface px-2 text-base text-text placeholder:text-text-dim @min-[530px]:flex-1 pointer-fine:text-[0.82rem]"
        />
        <div className="flex min-w-0 items-center gap-2 text-xs @min-[530px]:w-64">
          <select
            aria-label="Filter transcript"
            value={filter.tag ? key(filter.tag) : ""}
            onChange={(event) => {
              const tag = groups.flatMap(({ group, labels }) => labels.map((label) => ({ group, label })))
                .find((tag) => key(tag) === event.target.value) ?? null;
              onChange({ ...filter, tag });
            }}
            disabled={!groups.length}
            className="h-8 min-w-0 flex-1 cursor-pointer rounded border border-border-strong bg-surface px-1 text-text disabled:cursor-default disabled:text-text-dim"
          >
            <option value="">All clips</option>
            {groups.map(({ group, labels }) => (
              <optgroup key={group} label={group}>
                {labels.map((label) => <option key={label} value={key({ group, label })}>{label}</option>)}
              </optgroup>
            ))}
          </select>
          <span role="status" className="tnum whitespace-nowrap text-text-dim">
            {count} of {total} {total === 1 ? "clip" : "clips"}
          </span>
          {active && (
            <button type="button" onClick={event => {
              onChange(EMPTY_FILTER);
              if (event.detail === 0) search.current?.focus();
            }}
              className="h-8 rounded px-1 text-accent-bright hover:bg-surface-2">
              Clear
            </button>
          )}
        </div>
      </div>
      {onStopReplay ? (
        <button type="button" onClick={onStopReplay} className="mt-1 h-7 px-1 text-xs text-accent-bright">
          Stop replay · clip outside results
        </button>
      ) : active && count > 0 ? (
        <p className="mt-1 px-1 text-xs text-text-dim [@media(max-height:480px)]:sr-only">
          {filter.tag?.group === "Verified callsigns" ? "Verified matches" : "Matches only"} · Replay includes the full clip
        </p>
      ) : null}
    </div>
  );
}

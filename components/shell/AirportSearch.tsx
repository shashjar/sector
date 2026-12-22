"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { searchAirports, type Airport, type AirportIndex } from "@/lib/airportIndex";
import type { Feed } from "@/lib/feeds";

interface AirportSearchProps {
  airports: AirportIndex | null;
  loadFailed: boolean;
  onRetry: () => void;
  tunedMount: string | null;
  onChoose: (airport: Airport, feed?: Feed) => void;
}

const RESULT_LIMIT = 40;

export function AirportSearch({ airports, loadFailed, onRetry, tunedMount, onChoose }: AirportSearchProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  // One keyboard sequence across airport rows and their individual feed controls.
  const { groups, options, total } = useMemo(() => {
    const matches = airports ? searchAirports(airports, query) : [];
    const options: { airport: Airport; feed?: Feed }[] = [];
    const groups = matches.slice(0, RESULT_LIMIT).map((airport) => {
      const start = options.length;
      options.push({ airport });
      for (const feed of airport.feeds) options.push({ airport, feed });
      return { airport, start };
    });
    return { groups, options, total: matches.length };
  }, [airports, query]);

  const activeId = options[active] ? `${listId}-${active}` : undefined;
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId, query]);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    onChoose(option.airport, option.feed);
    // Dismiss the on-screen keyboard after a selection.
    if (window.matchMedia("(pointer: coarse)").matches) input.current?.blur();
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === "Escape") {
      close();
    } else if (key === "Enter") {
      if (open) choose(Math.max(0, active));
      else setOpen(true);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      setOpen(true);
      const count = options.length;
      if (!count) return;
      if (key === "ArrowDown") setActive((active + 1) % count);
      else setActive(active <= 0 ? count - 1 : active - 1);
    } else {
      return;
    }
    event.preventDefault();
  }

  function optionProps(index: number) {
    return {
      id: `${listId}-${index}`,
      role: "option",
      "aria-selected": active === index,
      tabIndex: -1,
      onClick: () => choose(index),
    };
  }

  const searching = !!query.trim();
  const heading = !airports ? "Loading airports…"
    : !total ? "No airports found"
    : !searching ? `Receivers · ${total} airports`
    : total > RESULT_LIMIT ? `First ${RESULT_LIMIT} of ${total} airports`
    : `${total} airport${total === 1 ? "" : "s"}`;

  return (
    <div
      ref={root}
      className="absolute top-3 left-3 z-20 flex max-h-[calc(100%-1.5rem)] w-[21rem] max-w-[calc(100%-1.5rem)] flex-col gap-1.5"
    >
      {loadFailed ? (
        <button type="button" onClick={onRetry} className="rounded border border-border-strong bg-surface p-2 text-sm text-accent">
          Airports unavailable · Try again
        </button>
      ) : (
        <div className="flex h-9 shrink-0 items-center rounded border border-border-strong bg-surface pl-3 shadow-md focus-within:border-accent">
          <label className="flex h-full min-w-0 flex-1 cursor-text items-center gap-2">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-accent">
              <circle cx="8" cy="8" r="5.5" />
              <path d="m12 12 5.5 5.5" />
            </svg>
            <input
              ref={input}
              role="combobox"
              disabled={!airports}
              aria-busy={!airports}
              aria-label="Search airports and browse receivers"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-activedescendant={activeId}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
              placeholder={airports ? "Find airport or receiver" : "Loading airports…"}
              className="min-w-0 flex-1 text-base pointer-fine:text-[0.82rem] text-text placeholder:text-text-dim focus-visible:outline-none"
              value={query}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onBlur={close}
              onChange={(event) => {
                const value = event.target.value;
                setOpen(true);
                setQuery(value);
                setActive(value.trim() ? 0 : -1);
              }}
              onKeyDown={onKeyDown}
            />
          </label>
          <button
            type="button"
            tabIndex={-1}
            disabled={!airports}
            aria-label={open ? "Close airport search" : "Browse receivers"}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (open) close();
              else {
                input.current?.focus();
                setOpen(true);
              }
            }}
            className="h-full px-3 text-text-dim hover:text-text"
          >
            <svg aria-hidden="true" width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="1.5" className={open ? "rotate-180" : ""}>
              <path d="m1 1.5 5 5 5-5" />
            </svg>
          </button>
        </div>
      )}

      {open && !loadFailed && (
        <div
          className="flex min-h-0 flex-col overflow-hidden rounded border border-border-strong bg-surface shadow-xl"
          onMouseDown={(event) => event.preventDefault()}
        >
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span role="status" className="label">{heading}</span>
            <span aria-hidden="true" className="font-mono text-[0.68rem] text-text-dim">↑ ↓ · Enter · Esc</span>
          </div>
          <div id={listId} role="listbox" aria-label="Airports and receivers" className="max-h-[28rem] overflow-y-auto overscroll-contain divide-y divide-border">
            {groups.map(({ airport, start }) => (
              <AirportGroup
                key={airport.ident}
                airport={airport}
                start={start}
                optionProps={optionProps}
                tunedMount={tunedMount}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AirportGroup({ airport, start, optionProps, tunedMount }: {
  airport: Airport;
  start: number;
  optionProps: (index: number) => React.ButtonHTMLAttributes<HTMLButtonElement>;
  tunedMount: string | null;
}) {
  const { ident, name, feeds, municipality, city, searchName } = airport;
  const label = municipality && !searchName.includes(city) ? `${name} · ${municipality}` : name;
  const count = feeds.length;

  return (
    <div role="group" aria-label={ident} className="p-1">
      <button
        type="button"
        {...optionProps(start)}
        aria-label={`Show ${ident}, ${label} on map, ${count || "no"} receiver${count === 1 ? "" : "s"}`}
        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 pointer-coarse:min-h-10 text-left hover:bg-surface-2 aria-selected:bg-accent-wash aria-selected:ring-1 aria-selected:ring-inset aria-selected:ring-accent"
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${count ? "bg-accent" : "border border-text-dim"}`} />
        <span className="font-mono text-[0.82rem]">{ident}</span>
        <span className="min-w-0 flex-1 text-xs leading-snug">{label}</span>
        {!count && <span className="text-[0.68rem] text-text-dim">No receiver</span>}
      </button>
      {count > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 pb-1.5 pl-[1.375rem]">
          {feeds.map((feed, i) => {
            const tuned = feed.mount === tunedMount;
            const positions = feed.positions.replaceAll(", ", " + ");
            return (
              <button
                key={feed.mount}
                type="button"
                {...optionProps(start + 1 + i)}
                aria-label={`${tuned ? "Tuned to" : "Tune"} ${ident} ${positions}`}
                className="flex items-center gap-1.5 rounded border border-border-strong px-2 py-1 text-xs text-accent hover:bg-surface-2 aria-selected:border-accent aria-selected:bg-accent aria-selected:text-bg"
              >
                <span aria-hidden="true" className="text-[0.65rem]">{tuned ? "✓" : "▶"}</span>
                {positions}
                {tuned && " · Tuned"}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { searchAirports, type Airport, type AirportIndex } from "@/lib/airportIndex";
import { findFeed, receiverSubtitle, type Feed } from "@/lib/feeds";
import { clearRecent, useSavedAirports } from "./savedAirports";

interface AirportSearchProps {
  airports: AirportIndex | null;
  loadFailed: boolean;
  onRetry: () => void;
  tunedMount: string | null;
  onChoose: (airport: Airport, feed?: Feed) => void;
}

const RESULT_LIMIT = 40;
const views = ["Receivers", "Favorites", "Recent"] as const;
type BrowseView = typeof views[number];
type Option = { airport: Airport; feed?: Feed };

function optionKey({ airport, feed }: Option) {
  return feed ? `feed-${feed.mount}` : `field-${airport.ident}`;
}

export function AirportSearch({ airports, loadFailed, onRetry, tunedMount, onChoose }: AirportSearchProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<BrowseView>("Receivers");
  const [selection, setSelection] = useState<string | null>(null);
  const { favorites, recent } = useSavedAirports();
  const searching = !!query.trim();
  const showingRecent = !searching && view === "Recent";
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  // One keyboard sequence across airport rows and their individual feed controls.
  const { groups, options, total } = useMemo(() => {
    const options: Option[] = [];
    if (!airports) return { groups: [], options, total: 0 };
    if (showingRecent) {
      for (const mount of recent) {
        const feed = findFeed(mount);
        const airport = feed && airports.byIdent.get(feed.airport);
        if (airport) options.push({ airport, feed });
      }
      return { groups: [], options, total: options.length };
    }
    const matches = !searching && view === "Favorites"
      ? favorites.flatMap((ident) => airports.byIdent.get(ident) ?? [])
      : searchAirports(airports, query);
    const groups = (searching ? matches.slice(0, RESULT_LIMIT) : matches).map((airport) => {
      const start = options.length;
      options.push({ airport });
      const visible = searching && matches.length === 1 ? airport.feeds : airport.feeds.slice(0, 3);
      for (const feed of visible) options.push({ airport, feed });
      return { airport, start, visible };
    });
    return { groups, options, total: matches.length };
  }, [airports, favorites, query, recent, searching, showingRecent, view]);

  // Keep keyboard focus on the same choice if another tab changes the library.
  const active = selection ? options.findIndex((option) => optionKey(option) === selection) : searching ? 0 : -1;
  const activeId = options[active] ? `${listId}-${active}` : undefined;
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId, query]);

  function close() {
    setOpen(false);
    setQuery("");
    setSelection(null);
    setView("Receivers");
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

  function browse(next: BrowseView, keyboard: boolean) {
    setOpen(true);
    setView(next);
    setSelection(null);
    // Let touch users browse with the chevron without raising a soft keyboard.
    if (keyboard || !window.matchMedia("(pointer: coarse)").matches) {
      input.current?.focus({ preventScroll: true });
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === "Escape") {
      close();
    } else if (key === "Enter") {
      if (!open) setOpen(true);
      else if (active >= 0) choose(active);
      else if (!selection && !showingRecent) choose(0);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      setOpen(true);
      const count = options.length;
      if (!count) return;
      const next = key === "ArrowDown" ? (active + 1) % count : active <= 0 ? count - 1 : active - 1;
      setSelection(optionKey(options[next]));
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

  const heading = !airports ? "Loading airports…"
    : showingRecent ? "Recently tuned"
    : !total ? "No airports found"
    : searching && total > RESULT_LIMIT ? `First ${RESULT_LIMIT} of ${total} airports`
    : `${total} airport${total === 1 ? "" : "s"}`;

  return (
    <div
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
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
              placeholder={airports ? "Airport, receiver or MHz" : "Loading airports…"}
              className="min-w-0 flex-1 text-base pointer-fine:text-[0.82rem] text-text placeholder:text-text-dim focus-visible:outline-none"
              value={query}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onChange={(event) => {
                const value = event.target.value;
                setOpen(true);
                setQuery(value);
                setSelection(null);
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
            onClick={(event) => {
              if (open) close();
              else browse("Receivers", event.detail === 0);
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
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              input.current?.focus();
              close();
              event.preventDefault();
            }
          }}
        >
          {!searching && (
            <div role="group" aria-label="Browse airports" className="grid shrink-0 grid-cols-3 gap-1 border-b border-border p-1">
              {views.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={(event) => browse(name, event.detail === 0)}
                  aria-pressed={name === view}
                  aria-controls={listId}
                  className="h-8 rounded text-xs font-medium text-text-dim hover:bg-surface-2 aria-pressed:bg-accent-wash aria-pressed:text-accent pointer-coarse:h-10"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <div key={searching ? "search" : view} className="max-h-[30rem] overflow-y-auto overscroll-contain">
            {!total && !searching && view !== "Receivers" ? (
              <p role="status" className="px-3 py-4 text-xs leading-relaxed text-text-dim">
                {showingRecent
                  ? "The last six receivers you tune will appear here on this device."
                  : "Select the star in an airport’s details to save it on this device."}
              </p>
            ) : (
              <div className="flex min-h-8 shrink-0 items-center justify-between gap-1 border-b border-border px-3">
                <span role="status" className="label">{heading}</span>
                {showingRecent ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      browse("Recent", event.detail === 0);
                      clearRecent();
                    }}
                    className="min-h-9 text-xs text-text-dim hover:text-text"
                  >
                    Clear history
                  </button>
                ) : (
                  <span aria-hidden="true" className="font-mono text-[0.68rem] text-text-dim">↑ ↓ · Enter · Esc</span>
                )}
              </div>
            )}
            <div id={listId} role="listbox" aria-label="Airports and receivers" className="divide-y divide-border">
              {showingRecent && options.map(({ airport, feed }, index) => feed && (
                <RecentReceiver
                  key={feed.mount}
                  airport={airport}
                  feed={feed}
                  tunedMount={tunedMount}
                  {...optionProps(index)}
                />
              ))}
              {groups.map(({ airport, start, visible }) => (
                <AirportGroup
                  key={airport.ident}
                  airport={airport}
                  start={start}
                  visible={visible}
                  optionProps={optionProps}
                  tunedMount={tunedMount}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RecentReceiver({ airport, feed, tunedMount, ...props }: {
  airport: Airport;
  feed: Feed;
  tunedMount: string | null;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const tuned = feed.mount === tunedMount;
  const positions = feed.positions.replaceAll(", ", " + ");
  return (
    <button
      type="button"
      {...props}
      aria-label={`${tuned ? "Tuned to" : "Tune"} ${airport.ident} ${positions}`}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-surface-2 aria-selected:bg-accent-wash aria-selected:ring-1 aria-selected:ring-inset aria-selected:ring-accent"
    >
      <span aria-hidden="true" className="text-accent">{tuned ? "✓" : "▶"}</span>
      <span className="min-w-0">
        <span className="font-mono text-[0.82rem]">{airport.ident}</span> · {positions}
        <span className="block truncate text-text-dim">{airport.name}</span>
      </span>
      {tuned && <span className="ml-auto text-accent">Tuned</span>}
    </button>
  );
}

function AirportGroup({ airport, start, visible, optionProps, tunedMount }: {
  airport: Airport;
  visible: Feed[];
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
        {count > visible.length && <span className="text-[0.7rem] text-accent-bright">All {count} →</span>}
        {!count && <span className="text-[0.68rem] text-text-dim">No receiver</span>}
      </button>
      {count > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 pb-1.5 pl-[1.375rem]">
          {visible.map((feed, i) => {
            const tuned = feed.mount === tunedMount;
            const positions = feed.positions.replaceAll(", ", " + ");
            const channels = receiverSubtitle(feed);
            const description = [feed.down && "Listed offline", channels && `${channels} MHz`].filter(Boolean).join(", ");
            const props = optionProps(start + 1 + i);
            return (
              <button
                key={feed.mount}
                type="button"
                {...props}
                aria-label={`${tuned ? "Tuned to" : "Tune"} ${ident} ${positions}`}
                aria-describedby={description ? `${props.id}-channels` : undefined}
                title={[feed.label, description].filter(Boolean).join(" · ")}
                className="flex max-w-full flex-wrap items-center gap-1.5 rounded border border-border-strong px-2 py-1.5 text-left text-xs text-accent hover:bg-surface-2 aria-selected:border-accent aria-selected:bg-accent aria-selected:text-bg pointer-coarse:min-h-10"
              >
                <span aria-hidden="true" className="text-[0.65rem]">{tuned ? "✓" : "▶"}</span>
                {positions}
                {feed.down ? <span className="text-[0.66rem]">Listed offline</span>
                  : feed.mhz.length === 1 && channels && <span className="font-mono text-[0.68rem]">{channels}</span>}
                {tuned && " · Tuned"}
                {description && <span className="sr-only" id={`${props.id}-channels`}>{description}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { loadAirports, searchAirports, type Airport, type AirportIndex } from "@/lib/airportIndex";

/** Jump to a local directory entry without starting a receiver or placing a point. */
export function AirportJump({ center }: { center: (airport: Airport) => void }) {
  const [index, setIndex] = useState<AirportIndex | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const results = useMemo(() =>
    index && query.trim() ? searchAirports(index, query).slice(0, 8) : [], [index, query]);
  const expanded = open && !!query.trim();

  useEffect(() => {
    if (!open || index || error) return;
    let mounted = true;
    loadAirports().then(
      (data) => { if (mounted) setIndex(data); },
      () => { if (mounted) setError(true); },
    );
    return () => { mounted = false; };
  }, [open, index, error]);

  useEffect(() => {
    if (expanded) document.getElementById(`jump-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [expanded, active, query]);

  function choose(airport: Airport | undefined) {
    if (!airport) return;
    setQuery("");
    setOpen(false);
    setActive(0);
    center(airport);
  }

  return (
    <div className="absolute top-2 left-2 z-10 flex max-h-[calc(100%-1rem)] w-72 max-w-[calc(100%-4rem)] flex-col gap-1">
      <label className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 shadow-md focus-within:border-accent">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-accent">
          <circle cx="8" cy="8" r="5.5" /><path d="m12 12 5.5 5.5" />
        </svg>
        <input type="search" role="combobox" aria-label="Center on airport" placeholder="Center on airport"
          aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? "route-airports" : undefined}
          aria-activedescendant={expanded && results[active] ? `jump-${active}` : undefined}
          autoComplete="off" spellCheck={false}
          className="min-w-0 flex-1 text-base placeholder:text-text-dim focus-visible:outline-none pointer-fine:text-sm"
          value={query} onFocus={() => { setOpen(true); setError(false); }} onBlur={() => setOpen(false)}
          onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              setQuery("");
              event.currentTarget.blur();
            } else if (event.key === "Enter") choose(results[active]);
            else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && results.length) {
              const offset = event.key === "ArrowDown" ? 1 : -1;
              setActive((active + offset + results.length) % results.length);
            } else return;
            event.preventDefault();
          }} />
      </label>
      {expanded && (
        <div id="route-airports" role="listbox" aria-label="Airport matches"
          className="divide-y divide-border overflow-y-auto overscroll-contain rounded-lg border border-border-strong bg-surface shadow-xl"
          onMouseDown={(event) => event.preventDefault()}>
          {results.map((airport, i) => (
            <button type="button" key={airport.ident} tabIndex={-1} role="option" aria-selected={i === active}
              id={`jump-${i}`} onClick={() => choose(airport)}
              className="flex min-h-11 w-full items-baseline gap-2 px-3 py-2 text-left text-xs hover:bg-surface-2 aria-selected:bg-accent-wash">
              <span className="font-mono text-accent-bright">{airport.ident}</span>{airport.name}
            </button>
          ))}
          {!results.length && <p role="option" aria-selected={false} aria-disabled="true" className="p-3 text-xs">
            {error ? "Airport directory unavailable. Focus search again to retry." : index ? "No matching airport." : "Loading airports…"}
          </p>}
        </div>
      )}
    </div>
  );
}

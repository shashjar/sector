import { useId, useState, type FormEvent } from "react";
import type { AirportCollection } from "@/lib/airportIndex";
import { parseTrafficFilters, type TrafficFilters } from "@/lib/trafficFilters";

const field = "flex min-w-0 flex-col gap-1 text-xs text-text-dim";
const control = "h-9 min-w-0 rounded border border-border-strong bg-surface-2 px-2 text-base text-text disabled:opacity-40 sm:text-sm";

function AirportField({ airports, initial }: { airports: AirportCollection; initial?: string }) {
  const id = useId();
  const [query, setQuery] = useState(initial ?? "");
  const term = query.trim().toUpperCase();
  const suggestions = term ? airports.features.filter(({ properties: p }) =>
    p.ident.includes(term) || p.icao?.includes(term) || p.name.toUpperCase().includes(term),
  ).slice(0, 10) : [];
  return (
    <label className={field}>
      Airport identifier
      <input name="airport" className={control} list={id} placeholder="KSQL" autoComplete="off" autoCapitalize="characters"
        value={query} onChange={event => setQuery(event.target.value)} />
      <datalist id={id}>
        {suggestions.map(({ properties }) => (
          <option key={properties.ident} value={properties.ident}>{properties.name}</option>
        ))}
      </datalist>
    </label>
  );
}

export function TrafficFilterForm({ airports, filters, apply }: {
  airports: AirportCollection;
  filters: TrafficFilters | null;
  apply: (next: TrafficFilters | null) => void;
}) {
  const [ground, setGround] = useState(filters?.status === "ground");
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const value = (key: string) => String(values.get(key) ?? "");
    const result = parseTrafficFilters({
      types: value("types"), status: value("status"), minFt: value("minFt"), maxFt: value("maxFt"),
      airport: value("airport"), radiusNm: value("radiusNm"),
    }, airports);
    if ("error" in result) return setError(result.error);
    apply(result.filters);
  }

  return (
    <form aria-label="Traffic filters" onSubmit={submit} onInput={() => setError("")} className="border-t border-border">
      <div className="space-y-3 p-4">
        <h3 className="label">Traffic filters</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className={field}>
            Status
            <select name="status" className={control} defaultValue={filters?.status ?? "all"}
              onChange={event => setGround(event.target.value === "ground")}>
              <option value="all">All reports</option>
              <option value="airborne">Airborne</option>
              <option value="ground">On ground</option>
            </select>
          </label>
          <label className={field}>
            Aircraft types
            <input name="types" className={control} placeholder="C172, B738" autoCapitalize="characters"
              autoComplete="off" defaultValue={filters?.types.join(", ")} />
          </label>
          <label className={field}>
            Min altitude (ft)
            <input type="number" name="minFt" className={control} placeholder="Any" disabled={ground}
              defaultValue={filters?.minFt ?? ""} />
          </label>
          <label className={field}>
            Max altitude (ft)
            <input type="number" name="maxFt" className={control} placeholder="Any" disabled={ground}
              defaultValue={filters?.maxFt ?? ""} />
          </label>
          <AirportField airports={airports} initial={filters?.near?.ident} />
          <label className={field}>
            Within (NM)
            <input type="number" step="any" name="radiusNm" className={control} placeholder="Any"
              defaultValue={filters?.near?.radiusNm ?? ""} />
          </label>
        </div>
        <p className="text-xs leading-relaxed text-text-dim">
          Filters use reported positions and barometric altitudes in this map area. Missing values won’t match a filter.
          Selected aircraft stay visible.
        </p>
        {error && <p role="alert" className="text-xs text-accent-bright">{error}</p>}
      </div>
      <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-border bg-surface px-4 py-2">
        <button type="button" onClick={() => apply(null)} className="h-9 rounded px-2 text-xs hover:bg-surface-2">
          Clear filters
        </button>
        <button type="submit" className="h-9 rounded border border-accent/60 bg-accent-wash px-3 text-xs font-medium text-accent-bright hover:border-accent">
          Apply filters
        </button>
      </div>
    </form>
  );
}

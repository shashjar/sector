import cycles from "@/public/data/procedures/cycles.json";

export type ProcedureCycle = (typeof cycles)[number];
export type Chart = [title: string, filename: string];
export type AirportCharts = { faa: string; diagrams: Chart[]; approaches: Chart[] };
type Index = Record<string, unknown>;

const SEARCH = "https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/dtpp/search/";

export function activeCycle(now: number) {
  return cycles.find(({ start, end }) => Date.parse(start) <= now && now < Date.parse(end));
}

export function procedureSearch(cycle?: ProcedureCycle, faa?: string) {
  if (!cycle || !faa) return SEARCH;
  return `${SEARCH}results/?cycle=${cycle.cycle}&ident=${encodeURIComponent(faa)}`;
}

export function chartUrl(cycle: ProcedureCycle, [, filename]: Chart) {
  return `https://aeronav.faa.gov/d-tpp/${cycle.cycle}/${filename}`;
}

function isChart(value: unknown): value is Chart {
  return Array.isArray(value) && value.length === 2 &&
    typeof value[0] === "string" && value[0].trim().length > 0 &&
    typeof value[1] === "string" && /^[0-9][a-z0-9_]*\.pdf$/.test(value[1]);
}

/** Reject damaged entries and deleted-chart placeholders before building URLs. */
export function chartsFor(index: Index, ident: string): AirportCharts | null {
  if (!Object.hasOwn(index, ident)) return null;
  const charts = index[ident] as AirportCharts;
  if (!charts || typeof charts.faa !== "string" || !/^[A-Z0-9]{2,4}$/.test(charts.faa) ||
      !Array.isArray(charts.diagrams) || !charts.diagrams.every(isChart) ||
      !Array.isArray(charts.approaches) || !charts.approaches.every(isChart) ||
      (!charts.diagrams.length && !charts.approaches.length)) {
    throw new Error("Invalid FAA chart entry");
  }
  return charts;
}

// Load the active cycle only when an airport opens. Share it across selections.
const indexes = new Map<string, Promise<Index>>();

export function loadCharts(cycle: ProcedureCycle, ident: string) {
  let index = indexes.get(cycle.cycle);
  if (!index) {
    index = fetch(`/data/procedures/${cycle.cycle}.json`, { signal: AbortSignal.timeout(15_000) })
      .then(async (response) => {
        if (!response.ok) throw new Error(`FAA chart index: HTTP ${response.status}`);
        const data = await response.json();
        if (data?.cycle !== cycle.cycle || !data.airports || typeof data.airports !== "object" ||
            Object.keys(data.airports).length !== cycle.counts.airports) {
          throw new Error("Invalid FAA chart index");
        }
        return data.airports as Index;
      });
    indexes.set(cycle.cycle, index);
  }
  const request = index;
  return request.then((entries) => chartsFor(entries, ident)).catch((error) => {
    if (indexes.get(cycle.cycle) === request) indexes.delete(cycle.cycle);
    throw error;
  });
}

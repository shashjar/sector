import type { RunwayWind, RunwayWinds } from "@/lib/metar";

function component(speed: number, gust: number | null): string {
  const peak = gust === null ? "" : `G${Math.abs(gust).toFixed(1)}`;
  return `${Math.abs(speed).toFixed(1)}${peak} kt`;
}

function along(end: RunwayWind): string {
  const speed = component(end.headwindKt, end.gustHeadwindKt);
  if (end.headwindKt === 0) return speed;
  return `${speed} ${end.headwindKt > 0 ? "headwind" : "tailwind"}`;
}

function across(end: RunwayWind): string {
  return component(end.crosswindKt, end.gustCrosswindKt);
}

export function RunwaySummary({ winds }: { winds: RunwayWinds }) {
  const { ends, favored } = winds;
  // Only use a shared summary when all the displayed values agree.
  const summaries = new Set((favored.length ? favored : ends).map((end) =>
    (end.headwindKt === 0 ? "" : along(end) + " · ") + across(end) + " crosswind",
  ));
  return (
    <span className="hidden min-w-0 items-baseline gap-1.5 whitespace-nowrap @min-[42rem]:flex">
      {favored.length ? (
        <>
          <span className="label">Wind favors</span>
          <span className="truncate">RWY {favored.map((end) => end.ident).join(" / ")}</span>
        </>
      ) : <span className="label">No wind preference</span>}
      {summaries.size === 1 && (
        <span className="hidden text-xs text-text-dim @min-[64rem]:inline">{[...summaries][0]}</span>
      )}
    </span>
  );
}

/** Runway straight ahead. Start the arrow on the side the wind comes from. */
function WindArrow({ end }: { end: RunwayWind }) {
  const rotation = end.crosswindFrom === "left" ? -end.offsetDeg : end.offsetDeg;
  return (
    <svg className="size-10 shrink-0" viewBox="-20 -20 40 40" aria-hidden="true">
      <rect x="-5" y="-15" width="10" height="30" rx="1" className="fill-border-strong" />
      <path d="M0 -13V13" stroke="currentColor" strokeDasharray="3 3" />
      <g transform={`rotate(${rotation})`} className="text-accent-bright">
        <path d="M0 -18V5" stroke="var(--bg)" strokeWidth="4.5" />
        <path d="M0 -18V5" stroke="currentColor" strokeWidth="2.5" />
        <path d="M0 11L-6 1H6Z" fill="currentColor" stroke="var(--bg)" />
      </g>
    </svg>
  );
}

export function WindTable({ winds }: { winds: RunwayWinds }) {
  const { ends, favored } = winds;
  return (
    <table className="tnum w-full table-fixed text-right text-xs sm:text-[0.82rem]">
      <caption className="mb-3 text-left">
        <span className="text-sm font-medium">Wind components</span>
        <span className="ml-2 text-xs text-text-dim">Runway use unknown</span>
        <span className="mt-1 block text-xs text-text-dim">
          Arrows point downwind as you face down each runway.
          {ends.some((end) => end.gustHeadwindKt !== null) && " G shows gusts at the reported direction."}
        </span>
      </caption>
      <thead className="label">
        <tr>
          <th className="pb-2 text-left font-normal">Runway</th>
          <th className="pb-2 font-normal">Along</th>
          <th className="pb-2 font-normal">Crosswind</th>
        </tr>
      </thead>
      <tbody>
        {ends.map((end) => (
          <tr key={end.ident} className="border-t border-border">
            <th scope="row" className="py-1 text-left font-normal">
              <span className="flex items-center gap-1 sm:gap-2">
                <WindArrow end={end} />
                <span>
                  <span className="font-mono">{end.ident}</span>
                  {favored.includes(end) && (
                    <span className="block text-[0.7rem] text-accent-bright">Favored</span>
                  )}
                </span>
              </span>
            </th>
            <td className="pl-1">{along(end)}</td>
            <td className="pl-1">
              {across(end)}
              {end.crosswindFrom && <span className="block text-xs text-text-dim">from {end.crosswindFrom}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

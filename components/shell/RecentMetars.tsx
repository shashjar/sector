import { LOOKBACK_HOURS, skyWithoutCeiling, type Observation } from "@/lib/metar";
import { reportAge } from "@/lib/reportAge";

function change(
  value: number | null,
  previous: number | null | undefined,
  lowerBound = false,
  previousLowerBound = false,
) {
  if (value === null || previous == null) return null;
  // 10+ SM to 15 SM is not necessarily an improvement.
  const up = value > previous && !previousLowerBound;
  const down = value < previous && !lowerBound;
  if (!up && !down) return null;
  return (
    <span className="ml-0.5 text-accent-bright" role="img" aria-label={up ? "increased" : "decreased"}>
      {up ? "↑" : "↓"}
    </span>
  );
}

function wind({ windDirDeg, windVariable, windSpeedKt, windGustKt }: Observation) {
  if (windSpeedKt === null) return "unknown";
  if (windSpeedKt === 0) return "calm";
  const direction = windDirDeg === null ? (windVariable ? "VRB" : "?") : `${windDirDeg}°`;
  return `${direction} ${windSpeedKt}${windGustKt === null ? "" : "G" + windGustKt}`;
}

const columns = "grid grid-cols-[1.1fr_1fr_1.2fr_1.65fr] items-center gap-1 text-right";

export function RecentMetars({ latest, history, now }: { latest: Observation; history: Observation[]; now: number }) {
  const reports = [latest, ...history];
  return (
    <details className="mt-4 border-t border-border pt-2">
      <summary className="cursor-pointer py-1.5 text-sm font-medium marker:text-accent-bright">
        Recent METARs
        <span className="ml-2 text-xs font-normal text-text-dim">Last {LOOKBACK_HOURS} hours</span>
      </summary>
      {history.length === 0 ? (
        <p className="text-xs text-text-dim">No earlier reports available for {latest.icao}.</p>
      ) : (
        <>
          <p className="mb-3 text-xs text-text-dim">
            Newest first. Arrows compare visibility, ceiling and wind speed with the previous report.
            Select a time for the raw METAR.
          </p>
          <div className={`${columns} pb-1.5 text-[0.7rem] text-text-dim`} aria-hidden="true">
            <span className="text-left">UTC</span>
            <span>Vis (SM)</span>
            <span>Ceil (ft)</span>
            <span>Wind (kt)</span>
          </div>
          {reports.map((report, index) => {
            const previous = reports[index + 1];
            const { visibilitySm, visibilityAtLeast, ceilingFt, windSpeedKt, observedAt, raw } = report;
            const time = new Date(observedAt).toISOString();
            return (
              <details key={observedAt} className="group border-t border-border">
                <summary className={`${columns} tnum cursor-pointer py-2 text-xs hover:bg-surface-2 sm:text-[0.8rem]`}>
                  <time dateTime={time} className="text-left">
                    <span className="mr-1 inline-block text-accent-bright group-open:rotate-90" aria-hidden="true">›</span>
                    {time.slice(11, 16)}<span className="sr-only"> UTC</span>
                  </time>
                  <span>
                    <span className="sr-only">Visibility in statute miles </span>
                    {visibilitySm === null ? "—" : `${visibilitySm}${visibilityAtLeast ? "+" : ""}`}
                    {change(visibilitySm, previous?.visibilitySm, visibilityAtLeast, previous?.visibilityAtLeast)}
                  </span>
                  <span>
                    <span className="sr-only">Ceiling in feet </span>
                    {ceilingFt?.toLocaleString() ?? skyWithoutCeiling(report.clouds)}
                    {change(ceilingFt, previous?.ceilingFt)}
                  </span>
                  <span>
                    <span className="sr-only">Wind true in knots </span>
                    {wind(report)}
                    {change(windSpeedKt, previous?.windSpeedKt)}
                  </span>
                </summary>
                <p className="mb-1 text-xs text-text-dim">{time.slice(0, 10)} UTC · {reportAge(observedAt, now)}</p>
                <code className="mb-2 block rounded bg-bg p-2 text-xs wrap-anywhere">
                  {raw || "Raw report unavailable"}
                </code>
              </details>
            );
          })}
        </>
      )}
    </details>
  );
}
